#!/usr/bin/env node
/**
 * Isolated Postgres drill for held operating_expenses.
 * Uses Docker postgres:17 only. Never connects to production.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const NAME = 'nexestate-operating-expenses-drill';
const MANAGER = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const PROPERTY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_PROPERTY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';

function docker(args, input) {
  return spawnSync('docker', args, {
    encoding: 'utf8',
    windowsHide: true,
    input,
    maxBuffer: 8 * 1024 * 1024,
  });
}

function lastLine(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

function heldSql(path) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
}

function psql(sql, { role, uid } = {}) {
  const setup = [
    uid ? `SELECT set_config('request.jwt.claim.sub', '${uid}', false);` : '',
    role ? `SET ROLE ${role};` : '',
    sql,
  ]
    .filter(Boolean)
    .join('\n');
  const result = docker(
    ['exec', '-i', NAME, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    setup,
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    value: lastLine(result.stdout),
  };
}

const results = [];
const failed = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  if (!ok) failed.push(name);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

docker(['rm', '-f', NAME]);
const start = docker(['run', '-d', '--name', NAME, '-e', 'POSTGRES_PASSWORD=drill-local-only', 'postgres:17']);
if (start.status !== 0) {
  console.error('FAIL start postgres:17', (start.stderr || start.stdout || '').slice(0, 400));
  process.exit(1);
}

let ready = false;
for (let i = 0; i < 40; i += 1) {
  const ping = docker(['exec', NAME, 'pg_isready', '-U', 'postgres']);
  if (ping.status === 0) {
    ready = true;
    break;
  }
  spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 1'], { windowsHide: true });
}
if (!ready) {
  console.error('FAIL postgres not ready');
  docker(['rm', '-f', NAME]);
  process.exit(1);
}

const boot = psql(`
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
DO $$ BEGIN CREATE ROLE authenticated NOINHERIT; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE anon NOINHERIT; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT USAGE ON SCHEMA auth TO authenticated, anon;
CREATE TABLE public.profiles (id uuid PRIMARY KEY);
CREATE TABLE public.properties (
  id uuid PRIMARY KEY,
  broker_id uuid,
  owner_id uuid
);
CREATE TABLE public.property_units (id uuid PRIMARY KEY, property_id uuid REFERENCES public.properties(id));
CREATE TABLE public.vendors (id uuid PRIMARY KEY);
CREATE TABLE public.service_requests (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.owns_property(p_property_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.properties
    WHERE id = p_property_id AND (broker_id = auth.uid() OR owner_id = auth.uid())
  )
$$;
CREATE OR REPLACE FUNCTION public.has_property_share(p_property_id uuid, p_min_level text DEFAULT 'view') RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.can_edit_property_ops(p_property_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.owns_property(p_property_id) OR public.has_property_share(p_property_id, 'edit')
$$;
CREATE OR REPLACE FUNCTION public.can_read_property_ops(p_property_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.owns_property(p_property_id) OR public.has_property_share(p_property_id, 'view') OR public.is_admin()
$$;
INSERT INTO public.profiles (id) VALUES ('${MANAGER}'), ('${OTHER}');
INSERT INTO public.properties (id, broker_id, owner_id) VALUES
  ('${PROPERTY}', '${MANAGER}', '${MANAGER}'),
  ('${OTHER_PROPERTY}', '${OTHER}', '${OTHER}');
GRANT SELECT ON public.properties, public.profiles TO authenticated;
`);
check('bootstrap isolated schema', boot.status === 0, boot.status === 0 ? '' : (boot.stderr || '').slice(0, 400));

const applied = psql(heldSql('docs/owner-activation-pack/sql/expenses-apply.sql'));
check('apply expenses migration', applied.status === 0, applied.status === 0 ? '' : (applied.stderr || '').slice(0, 400));

const deleteGrant = psql(`SELECT has_table_privilege('authenticated', 'public.operating_expenses', 'DELETE')::text;`);
check('authenticated cannot delete expenses', deleteGrant.value === 'false' || deleteGrant.value === 'f', deleteGrant.value);

const ownInsert = psql(
  `INSERT INTO public.operating_expenses (manager_id, property_id, category, amount, vat_amount, expense_date)
   VALUES ('${MANAGER}', '${PROPERTY}', 'תחזוקה', 100, 0, '2026-12-01');
   SELECT vat_amount::text FROM public.operating_expenses WHERE property_id = '${PROPERTY}';`,
  { role: 'authenticated', uid: MANAGER },
);
check('owner can insert expense and keep VAT 0', ownInsert.status === 0 && ownInsert.value === '0', `${ownInsert.value} ${ownInsert.stderr}`.slice(0, 200));

const foreignInsert = psql(
  `INSERT INTO public.operating_expenses (manager_id, property_id, category, amount, expense_date)
   VALUES ('${OTHER}', '${PROPERTY}', 'זר', 50, '2026-12-02');`,
  { role: 'authenticated', uid: OTHER },
);
check('foreign manager cannot insert on another property', foreignInsert.status !== 0, (foreignInsert.stderr || '').slice(0, 200));

const foreignRead = psql(
  `SELECT count(*)::text FROM public.operating_expenses;`,
  { role: 'authenticated', uid: OTHER },
);
check('foreign manager cannot read expenses', foreignRead.status === 0 && foreignRead.value === '0', foreignRead.value);

const cancel = psql(
  `UPDATE public.operating_expenses SET payment_status = 'cancelled' WHERE property_id = '${PROPERTY}';
   SELECT payment_status FROM public.operating_expenses WHERE property_id = '${PROPERTY}';`,
  { role: 'authenticated', uid: MANAGER },
);
check('owner can cancel without deleting', cancel.status === 0 && cancel.value === 'cancelled', `${cancel.value} ${cancel.stderr}`.slice(0, 200));

const stillThere = psql(`SELECT count(*)::text FROM public.operating_expenses;`);
check('cancelled expense remains in history', stillThere.value === '1', stillThere.value);

const deleteAttempt = psql(
  `DELETE FROM public.operating_expenses;`,
  { role: 'authenticated', uid: MANAGER },
);
check('direct delete is blocked', deleteAttempt.status !== 0, (deleteAttempt.stderr || '').slice(0, 160));

const blockedRollback = psql(heldSql('docs/owner-activation-pack/sql/expenses-rollback.sql'));
check(
  'rollback is blocked while expense rows exist',
  blockedRollback.status !== 0 && /contains business records/.test(blockedRollback.stderr || ''),
  (blockedRollback.stderr || '').slice(0, 200),
);

psql(`TRUNCATE public.operating_expenses;`);
const emptyRollback = psql(heldSql('docs/owner-activation-pack/sql/expenses-rollback.sql'));
const gone = psql(`SELECT (to_regclass('public.operating_expenses') IS NULL)::text;`);
check('rollback succeeds only after the table is empty', emptyRollback.status === 0 && (gone.value === 'true' || gone.value === 't'), `${emptyRollback.stderr} ${gone.value}`.slice(0, 200));

docker(['rm', '-f', NAME]);
console.log(failed.length ? `FAIL ${failed.length}` : `PASS ${results.length}/${results.length}`);
process.exit(failed.length ? 1 : 0);
