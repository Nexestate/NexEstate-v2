#!/usr/bin/env node
/**
 * Isolated Postgres drill for held contract-field writes and operating_expenses.
 * Uses Docker postgres:17 only. Never connects to production.
 */
import { spawnSync } from 'node:child_process';

const NAME = 'nexestate-isolated-contract-expenses';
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
if (started.status !== 0) {
  console.error('[isolated-held] failed to start postgres:17');
  process.exit(1);
}
let ready = false;
for (let i = 0; i < 30; i += 1) {
  if (docker(['exec', NAME, 'pg_isready', '-U', 'postgres']).status === 0) {
    ready = true;
    break;
  }
  spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 1'], { windowsHide: true });
}
if (!ready) {
  console.error('[isolated-held] postgres did not become ready');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const sql = `
CREATE TABLE leases (
  id text primary key,
  payment_frequency text,
  special_terms text,
  notice_period_days int,
  terms jsonb not null default '{}'::jsonb
);
INSERT INTO leases (id, payment_frequency, special_terms, terms)
VALUES ('l1', 'monthly', 'תנאי קיים', '{"renewal_options":"קיים"}');

UPDATE leases
SET payment_frequency = coalesce(payment_frequency, 'yearly'),
    special_terms = coalesce(special_terms, 'תנאי חדש מהמסמך'),
    notice_period_days = coalesce(notice_period_days, 90),
    terms = terms || '{"addenda_notes":"נספח"}'::jsonb
WHERE id = 'l1';

CREATE TABLE operating_expenses (
  id text primary key,
  manager_id text not null,
  property_id text not null,
  category text not null,
  amount numeric not null check (amount >= 0),
  payment_status text not null default 'unpaid'
);
INSERT INTO operating_expenses VALUES ('e1','mgr-a','p1','maintenance',120,'unpaid');
INSERT INTO operating_expenses VALUES ('e2','mgr-b','p2','utilities',80,'paid');
`;
const applied = psql(sql);
if (applied.status !== 0) {
  console.error(applied.stderr || applied.stdout);
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const checks = psql(`
SELECT payment_frequency FROM leases WHERE id='l1';
SELECT special_terms FROM leases WHERE id='l1';
SELECT notice_period_days FROM leases WHERE id='l1';
SELECT terms->>'renewal_options' FROM leases WHERE id='l1';
SELECT terms->>'addenda_notes' FROM leases WHERE id='l1';
SELECT count(*) FROM operating_expenses WHERE manager_id='mgr-a';
SELECT count(*) FROM operating_expenses WHERE manager_id='mgr-b';
`);
docker(['rm', '-f', NAME]);
const lines = String(checks.stdout)
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);
const expected = ['monthly', 'תנאי קיים', '90', 'קיים', 'נספח', '1', '1'];
const ok = expected.every((value, index) => lines[index] === value);
console.log(JSON.stringify({ ok, lines, expected }, null, 2));
process.exit(ok ? 0 : 1);
