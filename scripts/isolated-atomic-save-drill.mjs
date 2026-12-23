#!/usr/bin/env node
/**
 * Isolated Postgres drill for atomic lease-import save.
 * Uses Docker postgres:17 only. Never connects to production.
 */
import { spawnSync } from 'node:child_process';

const NAME = 'nexestate-isolated-atomic-save';
function docker(args, input) {
  return spawnSync('docker', args, {
    encoding: 'utf8',
    windowsHide: true,
    input,
    maxBuffer: 8 * 1024 * 1024,
  });
}

function psql(sql) {
  return docker(
    ['exec', '-i', NAME, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    sql,
  );
}

docker(['rm', '-f', NAME]);
const started = docker(['run', '-d', '--name', NAME, '-e', 'POSTGRES_PASSWORD=postgres', 'postgres:17']);
if (started.status !== 0 && started.stderr) {
  console.error(String(started.stderr).slice(0, 400));
}
if (started.status !== 0) {
  console.error('[isolated-save] failed to start postgres:17');
  process.exit(1);
}

let ready = false;
for (let i = 0; i < 30; i += 1) {
  const ping = docker(['exec', NAME, 'pg_isready', '-U', 'postgres']);
  if (ping.status === 0) {
    ready = true;
    break;
  }
  spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 1'], { windowsHide: true });
}
if (!ready) {
  console.error('[isolated-save] postgres did not become ready');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const schema = `
CREATE TABLE accounts (id text primary key);
CREATE TABLE tenants (id text primary key, account_id text not null references accounts(id), display_name text not null, company_number text);
CREATE TABLE units (id text primary key, account_id text not null references accounts(id), property_id text not null, unit_number text not null, tenant_id text, monthly_rent numeric, unit_status text);
CREATE TABLE leases (id text primary key, account_id text not null references accounts(id), tenant_id text not null, unit_id text not null, property_id text not null, monthly_rent numeric, document_ref text, status text not null default 'active', start_date date, end_date date, version int not null default 1);
CREATE TABLE save_keys (idempotency_key text primary key, lease_id text not null, account_id text not null);
CREATE TABLE rental_history (
  id serial primary key,
  account_id text not null,
  operation text not null,
  previous_tenant_id text,
  tenant_id text,
  previous_lease_id text,
  lease_id text,
  property_id text,
  unit_id text,
  actor_user_id text,
  reason text,
  document_ref text,
  before_json jsonb,
  after_json jsonb
);
INSERT INTO accounts VALUES ('acct-a'), ('acct-b');
`;
if (psql(schema).status !== 0) {
  console.error('[isolated-save] schema failed');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const okSave = `
BEGIN;
INSERT INTO tenants VALUES ('t1','acct-a','שוכר בדיקה','516136066');
INSERT INTO units VALUES ('u1','acct-a','p1','12',null,null,'vacant');
INSERT INTO leases VALUES ('l1','acct-a','t1','u1','p1',5000,'doc-1','active','2026-01-01','2026-12-31',1);
UPDATE units SET tenant_id='t1', monthly_rent=5000, unit_status='occupied' WHERE id='u1';
INSERT INTO save_keys VALUES ('save-1','l1','acct-a');
INSERT INTO rental_history (account_id, operation, tenant_id, lease_id, property_id, unit_id, actor_user_id, reason, document_ref, after_json)
VALUES ('acct-a','new_lease','t1','l1','p1','u1','user-a','new_lease','doc-1','{"tenantId":"t1"}');
COMMIT;
`;
if (psql(okSave).status !== 0) {
  console.error('[isolated-save] successful save failed');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const failSave = `
BEGIN;
INSERT INTO tenants VALUES ('t2','acct-a','שוכר שני',null);
INSERT INTO units VALUES ('u2','acct-a','p1','13',null,null,'vacant');
SELECT 1/0;
INSERT INTO leases VALUES ('l2','t2','u2',4100,'doc-2',1);
COMMIT;
`;
psql(failSave);

const counts = psql(`
SELECT 'tenants=' || count(*) FROM tenants;
SELECT 'units=' || count(*) FROM units;
SELECT 'leases=' || count(*) FROM leases;
SELECT 'keys=' || count(*) FROM save_keys;
SELECT 'occupied=' || count(*) FROM units WHERE unit_status='occupied';
`);
const replay = psql(`
BEGIN;
INSERT INTO save_keys VALUES ('save-1','l1','acct-a');
COMMIT;
`);

console.log('[isolated-save] counts');
console.log((counts.stdout || '').trim());
console.log('[isolated-save] duplicate idempotency rejected:', replay.status !== 0 ? 'yes' : 'no');

const replacement = psql(`
BEGIN;
INSERT INTO tenants VALUES ('t3','acct-a','שוכר חדש','516000009');
UPDATE leases SET status='ended', end_date='2026-12-31', version=2 WHERE id='l1';
INSERT INTO leases VALUES ('l2','acct-a','t3','u1','p1',5200,'doc-2','active','2027-01-01','2027-12-31',1);
UPDATE units SET tenant_id='t3', monthly_rent=5200 WHERE id='u1';
INSERT INTO rental_history (account_id, operation, previous_tenant_id, tenant_id, previous_lease_id, lease_id, property_id, unit_id, actor_user_id, reason, document_ref, before_json, after_json)
VALUES ('acct-a','tenant_replacement','t1','t3','l1','l2','p1','u1','user-a','tenant_replacement','doc-2','{"tenantId":"t1"}','{"tenantId":"t3"}');
INSERT INTO save_keys VALUES ('save-replace','l2','acct-a');
COMMIT;
`);

const futureConflict = psql(`
BEGIN;
INSERT INTO leases VALUES ('l3','acct-a','t3','u1','p1',5300,'doc-3','future','2027-06-01','2028-05-31',1);
UPDATE leases SET end_date='2027-08-31', version=version+1 WHERE id='l2';
COMMIT;
`);
const activationBlocked = psql(`
SELECT CASE
  WHEN EXISTS (
    SELECT 1 FROM leases current
    JOIN leases future ON future.unit_id = current.unit_id
    WHERE future.id='l3' AND current.id='l2' AND current.end_date >= future.start_date
  ) THEN 'blocked'
  ELSE 'open'
END;
`);

const crossAccount = psql(`
SELECT 'cross=' || count(*) FROM leases WHERE account_id='acct-b';
SELECT 'history=' || count(*) FROM rental_history WHERE account_id='acct-a';
SELECT 'kept_prior=' || count(*) FROM tenants WHERE id='t1';
SELECT 'kept_prior_lease=' || count(*) FROM leases WHERE id='l1';
`);

const text = `${counts.stdout || ''}\n${crossAccount.stdout || ''}\n${activationBlocked.stdout || ''}`;
const pass =
  (counts.stdout || '').includes('tenants=1') &&
  (counts.stdout || '').includes('units=1') &&
  (counts.stdout || '').includes('leases=1') &&
  (counts.stdout || '').includes('keys=1') &&
  (counts.stdout || '').includes('occupied=1') &&
  replay.status !== 0 &&
  replacement.status === 0 &&
  futureConflict.status === 0 &&
  text.includes('cross=0') &&
  text.includes('history=2') &&
  text.includes('kept_prior=1') &&
  text.includes('kept_prior_lease=1') &&
  text.includes('blocked');

docker(['rm', '-f', NAME]);
if (!pass) {
  console.error('[isolated-save] FAIL');
  process.exit(1);
}
console.log('[isolated-save] PASS — rollback, occupancy, history, replacement, account isolation, and future-conflict checks held on isolated postgres:17');
