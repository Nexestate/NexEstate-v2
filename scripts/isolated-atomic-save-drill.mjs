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
CREATE TABLE tenants (id text primary key, display_name text not null, company_number text);
CREATE TABLE units (id text primary key, unit_number text not null, tenant_id text, monthly_rent numeric, unit_status text);
CREATE TABLE leases (id text primary key, tenant_id text not null, unit_id text not null, monthly_rent numeric, document_ref text, version int not null default 1);
CREATE TABLE save_keys (idempotency_key text primary key, lease_id text not null);
`;
if (psql(schema).status !== 0) {
  console.error('[isolated-save] schema failed');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const okSave = `
BEGIN;
INSERT INTO tenants VALUES ('t1','שוכר בדיקה','516136066');
INSERT INTO units VALUES ('u1','12',null,null,'vacant');
INSERT INTO leases VALUES ('l1','t1','u1',5000,'doc-1',1);
UPDATE units SET tenant_id='t1', monthly_rent=5000, unit_status='occupied' WHERE id='u1';
INSERT INTO save_keys VALUES ('save-1','l1');
COMMIT;
`;
if (psql(okSave).status !== 0) {
  console.error('[isolated-save] successful save failed');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const failSave = `
BEGIN;
INSERT INTO tenants VALUES ('t2','שוכר שני',null);
INSERT INTO units VALUES ('u2','13',null,null,'vacant');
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
INSERT INTO save_keys VALUES ('save-1','l1');
COMMIT;
`);

console.log('[isolated-save] counts');
console.log((counts.stdout || '').trim());
console.log('[isolated-save] duplicate idempotency rejected:', replay.status !== 0 ? 'yes' : 'no');

const text = counts.stdout || '';
const pass =
  text.includes('tenants=1') &&
  text.includes('units=1') &&
  text.includes('leases=1') &&
  text.includes('keys=1') &&
  text.includes('occupied=1') &&
  replay.status !== 0;

docker(['rm', '-f', NAME]);
if (!pass) {
  console.error('[isolated-save] FAIL');
  process.exit(1);
}
console.log('[isolated-save] PASS — rollback, occupancy update, and idempotency held on isolated postgres:17');
