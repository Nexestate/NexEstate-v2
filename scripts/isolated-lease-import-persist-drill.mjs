#!/usr/bin/env node
/**
 * Isolated Postgres drill for held history + atomic lease-import RPCs.
 * Uses Docker postgres:17 only. Never connects to production.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const NAME = 'nexestate-lease-import-persist-drill';
const MANAGER = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const PROPERTY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UNIT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const UNIT2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc';
const TENANT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const LEASE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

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
  return { ...result, value: lastLine(result.stdout) };
}

function stop() {
  docker(['rm', '-f', NAME]);
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

stop();
const start = docker(['run', '-d', '--name', NAME, '-e', 'POSTGRES_PASSWORD=drill-local-only', 'postgres:17']);
if (start.status !== 0) {
  console.error('FAIL start postgres:17', (start.stderr || start.stdout || '').slice(0, 400));
  process.exit(1);
}

let ready = false;
for (let i = 0; i < 30; i += 1) {
  if (docker(['exec', NAME, 'pg_isready', '-U', 'postgres']).status === 0) {
    ready = true;
    break;
  }
  spawnSync(process.execPath, ['-e', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)'], {
    windowsHide: true,
  });
}
if (!ready) {
  console.error('FAIL postgres not ready');
  stop();
  process.exit(1);
}

const bootstrap = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT false $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, is_active boolean NOT NULL DEFAULT true);
CREATE OR REPLACE FUNCTION public.admin_is_user_banned(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT p_user_id = '33333333-3333-3333-3333-333333333333' $$;
CREATE TABLE public.properties (
  id uuid PRIMARY KEY,
  broker_id uuid,
  owner_id uuid
);
CREATE OR REPLACE FUNCTION public.owns_property(p_property_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.properties
    WHERE id = p_property_id AND (broker_id = auth.uid() OR owner_id = auth.uid())
  );
$$;
CREATE OR REPLACE FUNCTION public.has_property_share(p_property_id uuid, p_min_level text DEFAULT 'view') RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE TABLE public.property_units (
  id uuid PRIMARY KEY,
  property_id uuid NOT NULL REFERENCES public.properties(id),
  unit_number text NOT NULL,
  tenant_id uuid,
  unit_status text,
  monthly_rent numeric,
  updated_at timestamptz DEFAULT now()
);
CREATE TYPE public.tenant_type AS ENUM ('individual', 'company', 'family', 'organization', 'sole_proprietor');
CREATE TYPE public.tenant_status AS ENUM ('active', 'inactive', 'pending_approval', 'blacklisted', 'moved_out', 'ending', 'ended');
CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid,
  broker_id uuid,
  full_name text,
  tenant_type public.tenant_type NOT NULL DEFAULT 'individual',
  company_number text,
  id_number text,
  phone text,
  email text,
  status public.tenant_status NOT NULL DEFAULT 'pending_approval',
  property_id uuid,
  unit_id uuid
);
CREATE TYPE public.finance_rent_amount_basis AS ENUM ('net', 'gross', 'unknown');
CREATE TABLE public.leases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid,
  property_id uuid,
  unit_id uuid,
  tenant_id uuid,
  start_date date,
  end_date date,
  monthly_rent numeric,
  deposit numeric,
  include_vat boolean DEFAULT true,
  vat_rate numeric DEFAULT 18,
  currency text NOT NULL DEFAULT 'ILS',
  terms jsonb NOT NULL DEFAULT '{}'::jsonb,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  monthly_rent_amount_basis public.finance_rent_amount_basis NOT NULL DEFAULT 'unknown',
  is_active boolean NOT NULL DEFAULT true,
  terminated_date date,
  termination_reason text,
  payment_frequency text,
  payment_day integer,
  index_linked boolean,
  index_base numeric,
  rent_increase_type text,
  rent_increase_value numeric,
  rent_increase_frequency text,
  security_deposit_type text,
  security_deposit_amount numeric,
  security_deposit_details text,
  security_check_amount numeric,
  security_check_details text,
  special_terms text,
  notice_period_days integer,
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid,
  tenant_id uuid,
  amount numeric
);

INSERT INTO public.profiles VALUES ('${MANAGER}', true), ('${OTHER}', true), ('33333333-3333-3333-3333-333333333333', true);
INSERT INTO public.properties VALUES ('${PROPERTY}', '${MANAGER}', '${MANAGER}');
INSERT INTO public.property_units VALUES ('${UNIT}', '${PROPERTY}', '12', '${TENANT}', 'occupied', 4000, now());
INSERT INTO public.property_units VALUES ('${UNIT2}', '${PROPERTY}', '13', NULL, 'available', NULL, now());
INSERT INTO public.tenants (id, manager_id, broker_id, full_name, status, property_id, unit_id)
VALUES ('${TENANT}', '${MANAGER}', '${MANAGER}', 'שוכר קיים', 'active', '${PROPERTY}', '${UNIT}');
INSERT INTO public.leases (id, manager_id, property_id, unit_id, tenant_id, start_date, end_date, monthly_rent, is_active)
VALUES ('${LEASE}', '${MANAGER}', '${PROPERTY}', '${UNIT}', '${TENANT}', '2026-01-01', '2026-12-31', 4000, true);
INSERT INTO public.payments (lease_id, tenant_id, amount) VALUES ('${LEASE}', '${TENANT}', 4000);

GRANT SELECT, INSERT, UPDATE ON public.properties, public.property_units, public.tenants, public.leases, public.payments TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
`;

const boot = psql(bootstrap);
check('bootstrap isolated schema', boot.status === 0, boot.status === 0 ? '' : (boot.stderr || '').slice(0, 400));

const historyApplied = psql(heldSql('supabase/migrations-held/20261223160000_lease_rental_history_held.sql'));
check('apply history migration', historyApplied.status === 0, historyApplied.status === 0 ? '' : (historyApplied.stderr || '').slice(0, 400));

const rpcApplied = psql(heldSql('supabase/migrations-held/20261223170000_lease_import_atomic_rpc_held.sql'));
check('apply atomic rpc migration', rpcApplied.status === 0, rpcApplied.status === 0 ? '' : (rpcApplied.stderr || '').slice(0, 400));

const gateOff = psql(`SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton;`);
check('persist gate starts off', gateOff.value === 'false' || gateOff.value === 'f', gateOff.value);

const blockedByGate = psql(
  `SELECT public.apply_lease_import_atomic('{"idempotency_key":"gate-off","operation":"new_lease","property_id":"${PROPERTY}","unit_id":"${UNIT}","tenant_full_name":"חסום שער","start_date":"2028-01-01","monthly_rent":1000,"is_future":true}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'persist rpc blocked while server gate is off',
  blockedByGate.status !== 0 && /lease persist writes are not approved/.test(blockedByGate.stderr || ''),
  (blockedByGate.stderr || '').slice(0, 200),
);

const searchPath = psql(`
SELECT ('search_path=public, pg_temp' = ANY (p.proconfig))::text
FROM pg_proc p WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure;
`);
check('apply search_path from proconfig', searchPath.value === 'true' || searchPath.value === 't', searchPath.value);

const publicExec = psql(`
SELECT EXISTS (
  SELECT 1 FROM pg_proc p
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
    AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
)::text;
`);
check('PUBLIC has no execute via aclexplode', publicExec.value === 'false' || publicExec.value === 'f', publicExec.value);

psql(`UPDATE public.lease_persist_runtime SET writes_enabled = true WHERE singleton;`);

const grants = psql(`
SELECT has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE')::text
 || ',' || has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE')::text
 || ',' || has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT')::text
 || ',' || has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT')::text;
`);
check('history is select-only for authenticated', grants.value === 'false,false,false,true', grants.value);

const directInsert = psql(
  `INSERT INTO public.lease_rental_history (manager_id, property_id, unit_id, operation, idempotency_key)
   VALUES ('${MANAGER}', '${PROPERTY}', '${UNIT}', 'new_lease', 'direct-insert');`,
  { role: 'authenticated', uid: MANAGER },
);
check('direct history insert is blocked', directInsert.status !== 0, (directInsert.stderr || '').slice(0, 160));

const anonExec = psql(
  `SELECT public.apply_lease_import_atomic('{"idempotency_key":"anon-1"}'::jsonb);`,
  { role: 'anon' },
);
check('anon cannot execute persist rpc', anonExec.status !== 0, (anonExec.stderr || '').slice(0, 160));

psql(`
INSERT INTO public.lease_rental_history (
  manager_id, property_id, unit_id, operation, idempotency_key
) VALUES ('${MANAGER}', '${PROPERTY}', '${UNIT}', 'new_lease', 'seed-history');
`);
const mutate = psql(`UPDATE public.lease_rental_history SET notes = 'x' WHERE idempotency_key='seed-history';`);
const del = psql(`DELETE FROM public.lease_rental_history WHERE idempotency_key='seed-history';`);
const trunc = psql(`TRUNCATE public.lease_rental_history;`);
check(
  'history update delete and truncate blocked',
  mutate.status !== 0 && del.status !== 0 && trunc.status !== 0,
  `${(mutate.stderr || '').slice(0, 60)} | ${(del.stderr || '').slice(0, 60)} | ${(trunc.stderr || '').slice(0, 60)}`,
);
psql(`ALTER TABLE public.lease_rental_history DISABLE TRIGGER lease_rental_history_no_update; DELETE FROM public.lease_rental_history WHERE idempotency_key='seed-history'; ALTER TABLE public.lease_rental_history ENABLE TRIGGER lease_rental_history_no_update;`);

const replacement = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'replace-1',
    operation: 'tenant_replacement',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'שוכר מחליף',
    start_date: '2026-04-01',
    end_date: '2027-03-31',
    monthly_rent: 4200,
    include_vat: true,
    vat_rate: 18,
    monthly_rent_amount_basis: 'net',
    previous_lease_id: LEASE,
    agreed_end_date: '2026-03-31',
    agreed_end_approved: true,
    retroactive_approved: true,
    document_ref: 'user/imports/q1/original.pdf',
    linked_documents: ['user/imports/q1/original.pdf'],
    reason: 'tenant_replacement',
    before_state: { tenantId: TENANT, monthlyRent: 4000 },
    after_state: { monthlyRent: 4200 },
    approved_by_user_id: OTHER,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
check('replacement persist succeeds', replacement.status === 0, (replacement.value || replacement.stderr || '').slice(0, 240));

const afterReplace = psql(`
SELECT (SELECT count(*) FROM public.leases)::text
 || ',' || (SELECT is_active::text FROM public.leases WHERE id='${LEASE}')
 || ',' || (SELECT tenant_id::text FROM public.property_units WHERE id='${UNIT}')
 || ',' || (SELECT count(*) FROM public.payments WHERE tenant_id='${TENANT}')::text
 || ',' || (SELECT count(*) FROM public.lease_rental_history)::text;
`);
const replaceParts = afterReplace.value.split(',');
check(
  'replacement keeps prior lease and payments, writes history',
  replaceParts[0] === '2' && replaceParts[1] === 'false' && replaceParts[2] !== TENANT && replaceParts[3] === '1' && replaceParts[4] === '1',
  afterReplace.value,
);

const replay = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'replace-1',
    operation: 'tenant_replacement',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'שוכר מחליף',
    start_date: '2026-04-01',
    end_date: '2027-03-31',
    monthly_rent: 4200,
    include_vat: true,
    vat_rate: 18,
    monthly_rent_amount_basis: 'net',
    previous_lease_id: LEASE,
    agreed_end_date: '2026-03-31',
    agreed_end_approved: true,
    retroactive_approved: true,
    document_ref: 'user/imports/q1/original.pdf',
    linked_documents: ['user/imports/q1/original.pdf'],
    reason: 'tenant_replacement',
    before_state: { tenantId: TENANT, monthlyRent: 4000 },
    after_state: { monthlyRent: 4200 },
    approved_by_user_id: OTHER,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const leaseCount = psql(`SELECT count(*) FROM public.leases;`);
check('duplicate persist is idempotent', replay.status === 0 && leaseCount.value === '2' && /"replayed": true/.test(replay.stdout), `${replay.stdout} ${leaseCount.value}`.slice(0, 200));

const approver = psql(`SELECT approved_by_user_id FROM public.lease_rental_history WHERE idempotency_key='replace-1';`);
check('approved_by_user_id is forced to the caller', approver.value === MANAGER, approver.value);

const future = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'future-1',
    operation: 'future_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: TENANT,
    start_date: '2027-06-01',
    end_date: '2028-05-31',
    monthly_rent: 4500,
    is_future: true,
    previous_lease_id: LEASE,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const unitTenant = psql(`SELECT tenant_id FROM public.property_units WHERE id='${UNIT}';`);
const futureActive = psql(`SELECT is_active FROM public.leases WHERE start_date='2027-06-01';`);
check(
  'future lease does not replace current tenant',
  future.status === 0 && unitTenant.value !== TENANT && (futureActive.value === 'f' || futureActive.value === 'false'),
  `${future.stderr || future.stdout || ''} unit=${unitTenant.value} active=${futureActive.value}`.slice(0, 240),
);

const futureOverlap = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'future-2',
    operation: 'future_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'שוכר עתידי מתחרה',
    start_date: '2027-08-01',
    end_date: '2028-07-31',
    monthly_rent: 4600,
    is_future: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'competing future lease is blocked',
  futureOverlap.status !== 0 && /overlapping future lease/.test(futureOverlap.stderr || ''),
  (futureOverlap.stderr || '').slice(0, 200),
);

const failMid = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'fail-1',
    operation: 'new_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'שוכר כשל',
    start_date: '2026-05-01',
    monthly_rent: 1000,
    retroactive_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterFail = psql(`SELECT count(*) FROM public.tenants WHERE full_name='שוכר כשל';`);
check(
  'overlap failure leaves no partial tenant',
  failMid.status !== 0 && afterFail.value === '0' && /overlapping active lease/.test(failMid.stderr || ''),
  (failMid.stderr || '').slice(0, 200),
);

const foreign = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'foreign-1',
    operation: 'new_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'זר',
    start_date: '2028-01-01',
    monthly_rent: 1000,
    is_future: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: OTHER },
);
check('foreign manager cannot persist', foreign.status !== 0, (foreign.stderr || '').slice(0, 200));

const banned = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'banned-1',
    operation: 'new_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'חסום',
    start_date: '2028-01-01',
    monthly_rent: 1000,
    is_future: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: '33333333-3333-3333-3333-333333333333' },
);
check('banned manager cannot persist', banned.status !== 0 && /banned/.test(banned.stderr || ''), (banned.stderr || '').slice(0, 200));

const historyId = psql(`SELECT id FROM public.lease_rental_history WHERE idempotency_key='replace-1';`);
const corrected = psql(
  `SELECT public.correct_lease_import_atomic('${historyId.value}'::uuid, 'טעות ייבוא', true);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'correction is blocked after later operations on the same unit',
  corrected.status !== 0 && /later business operations exist/.test(corrected.stderr || ''),
  (corrected.stderr || '').slice(0, 200),
);
const paymentsKept = psql(`SELECT count(*) FROM public.payments WHERE tenant_id='${TENANT}';`);
check('later-operation correction does not move payments', paymentsKept.value === '1', paymentsKept.value);

const payloadMismatch = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'replace-1',
    operation: 'tenant_replacement',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_full_name: 'שוכר אחר',
    start_date: '2026-04-01',
    monthly_rent: 9999,
    previous_lease_id: LEASE,
    agreed_end_date: '2026-03-31',
    agreed_end_approved: true,
    retroactive_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'same idempotency key with a different payload is rejected',
  payloadMismatch.status !== 0 && /different payload/.test(payloadMismatch.stderr || ''),
  (payloadMismatch.stderr || '').slice(0, 200),
);

const leasesBeforeFields = psql(`SELECT count(*) FROM public.leases;`);
const historyBeforeFields = psql(`SELECT count(*) FROM public.lease_rental_history;`);
const missingFieldsFn = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'fields-missing-fn',
    operation: 'future_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: TENANT,
    start_date: '2028-09-01',
    end_date: '2029-08-31',
    monthly_rent: 4700,
    is_future: true,
    contract_fields: { payment_frequency: 'monthly', notice_period_days: 60 },
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const leasesAfterMissingFn = psql(`SELECT count(*) FROM public.leases;`);
const historyAfterMissingFn = psql(`SELECT count(*) FROM public.lease_rental_history;`);
check(
  'contract_fields without stage 3b rolls back the whole persist',
  missingFieldsFn.status !== 0
    && /apply_lease_contract_fields is not available/.test(missingFieldsFn.stderr || '')
    && leasesAfterMissingFn.value === leasesBeforeFields.value
    && historyAfterMissingFn.value === historyBeforeFields.value,
  `${missingFieldsFn.stderr || ''} leases=${leasesAfterMissingFn.value}`.slice(0, 240),
);

const fieldsApplied = psql(heldSql('supabase/migrations-held/20261224120000_lease_import_contract_fields_held.sql'));
check('apply contract fields migration', fieldsApplied.status === 0, fieldsApplied.status === 0 ? '' : (fieldsApplied.stderr || '').slice(0, 400));

const fieldsExec = psql(
  `SELECT has_function_privilege('authenticated', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')::text;`,
);
check('authenticated cannot execute contract fields rpc directly', fieldsExec.value === 'false', fieldsExec.value);

const withFields = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'fields-ok',
    operation: 'future_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: TENANT,
    start_date: '2028-09-01',
    end_date: '2029-08-31',
    monthly_rent: 4700,
    is_future: true,
    contract_fields: {
      payment_frequency: 'monthly',
      notice_period_days: 60,
      index_linked: true,
      security_deposit_amount: 9000,
    },
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const savedFields = psql(`
SELECT coalesce(payment_frequency,'') || ',' || coalesce(notice_period_days::text,'') || ',' || coalesce(index_linked::text,'')
FROM public.leases WHERE start_date='2028-09-01';
`);
check(
  'contract fields persist in the same transaction as lease and history',
  withFields.status === 0 && /^monthly,60,(t|true)$/.test(savedFields.value),
  `${withFields.stderr || withFields.stdout || ''} ${savedFields.value}`.slice(0, 240),
);

const leasesBeforeBad = psql(`SELECT count(*) FROM public.leases;`);
const historyBeforeBad = psql(`SELECT count(*) FROM public.lease_rental_history;`);
const badFields = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'fields-bad',
    operation: 'future_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: TENANT,
    start_date: '2029-09-01',
    end_date: '2030-08-31',
    monthly_rent: 4800,
    is_future: true,
    contract_fields: { payment_day: 'not-a-number' },
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const leasesAfterBad = psql(`SELECT count(*) FROM public.leases;`);
const historyAfterBad = psql(`SELECT count(*) FROM public.lease_rental_history;`);
check(
  'invalid contract fields roll back lease and history',
  badFields.status !== 0
    && /invalid input syntax|integer/.test(badFields.stderr || '')
    && leasesAfterBad.value === leasesBeforeBad.value
    && historyAfterBad.value === historyBeforeBad.value,
  `${badFields.stderr || ''} leases=${leasesAfterBad.value}`.slice(0, 240),
);

const activeLease = psql(`SELECT id FROM public.leases WHERE unit_id='${UNIT}' AND is_active = true LIMIT 1;`);
const activeTenant = psql(`SELECT tenant_id FROM public.leases WHERE id='${activeLease.value}';`);
psql(`UPDATE public.leases SET payment_frequency = 'monthly', notice_period_days = 30 WHERE id='${activeLease.value}';`);
const missingKeeps = psql(
  `SELECT public.apply_lease_contract_fields('${activeLease.value}'::uuid, '{"notice_period_days":90}'::jsonb);`,
  { uid: MANAGER },
);
const afterMissing = psql(`SELECT payment_frequency || ',' || notice_period_days::text FROM public.leases WHERE id='${activeLease.value}';`);
check(
  'unapproved present field does not overwrite existing contract value',
  missingKeeps.status === 0 && afterMissing.value === 'monthly,30',
  `${missingKeeps.stderr || ''} ${afterMissing.value}`.slice(0, 200),
);

const approvedOverwrite = psql(
  `SELECT public.apply_lease_contract_fields('${activeLease.value}'::uuid, '{"fields_approved":true,"notice_period_days":90}'::jsonb);`,
  { uid: MANAGER },
);
const afterApproved = psql(`SELECT notice_period_days::text FROM public.leases WHERE id='${activeLease.value}';`);
check(
  'approved present field updates existing contract value',
  approvedOverwrite.status === 0 && afterApproved.value === '90',
  `${approvedOverwrite.stderr || ''} ${afterApproved.value}`.slice(0, 200),
);

const updateApproved = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'update-approved-1',
    operation: 'update',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: activeTenant.value,
    lease_id: activeLease.value,
    start_date: '2026-04-01',
    end_date: '2027-03-31',
    monthly_rent: 4550,
    fields_approved: true,
    contract_fields: { notice_period_days: 45, payment_frequency: 'monthly' },
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterUpdate = psql(`SELECT monthly_rent::text || ',' || notice_period_days::text FROM public.leases WHERE id='${activeLease.value}';`);
check(
  'approved lease update writes rent and contract fields together',
  updateApproved.status === 0 && afterUpdate.value === '4550,45',
  `${updateApproved.stderr || updateApproved.stdout || ''} ${afterUpdate.value}`.slice(0, 240),
);

const updateHistoryId = psql(`SELECT id FROM public.lease_rental_history WHERE idempotency_key='update-approved-1';`);
const correctedUpdate = psql(
  `SELECT public.correct_lease_import_atomic('${updateHistoryId.value}'::uuid, 'תיקון עדכון', true);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterCorrectUpdate = psql(`SELECT monthly_rent::text || ',' || notice_period_days::text FROM public.leases WHERE id='${activeLease.value}';`);
check(
  'correction restores previous rent and extended contract fields',
  correctedUpdate.status === 0 && afterCorrectUpdate.value === '4200,90',
  `${correctedUpdate.stderr || ''} ${afterCorrectUpdate.value}`.slice(0, 240),
);

const otherHistory = psql(`SELECT count(*) FROM public.lease_rental_history;`, { role: 'authenticated', uid: OTHER });
check('foreign manager cannot read history', otherHistory.status === 0 && otherHistory.value === '0', otherHistory.value);

const newLeaseNoVat = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'new-novat',
    operation: 'new_lease',
    property_id: PROPERTY,
    unit_id: UNIT2,
    tenant_full_name: 'שוכר בלי מעמ',
    start_date: '2026-06-01',
    end_date: '2027-05-31',
    monthly_rent: 3100,
    retroactive_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const vatStored = psql(`SELECT coalesce(include_vat::text,'null') || ',' || coalesce(vat_rate::text,'null') FROM public.leases WHERE unit_id='${UNIT2}';`);
check(
  'new lease does not invent VAT 18 or include_vat true',
  newLeaseNoVat.status === 0 && vatStored.value === 'null,null',
  `${newLeaseNoVat.stderr || ''} ${vatStored.value}`.slice(0, 200),
);

const updateCreatesTenant = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'update-new-tenant',
    operation: 'update',
    property_id: PROPERTY,
    unit_id: UNIT2,
    tenant_full_name: 'שוכר לא אמור להיווצר',
    lease_id: psql(`SELECT id FROM public.leases WHERE unit_id='${UNIT2}' LIMIT 1;`).value,
    start_date: '2026-06-01',
    monthly_rent: 3100,
    fields_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const strayTenant = psql(`SELECT count(*) FROM public.tenants WHERE full_name='שוכר לא אמור להיווצר';`);
check('update does not create a new tenant', strayTenant.value === '0', `${updateCreatesTenant.stderr || ''} ${strayTenant.value}`.slice(0, 200));

const extension = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'extend-1',
    operation: 'lease_extension',
    property_id: PROPERTY,
    unit_id: UNIT2,
    lease_id: psql(`SELECT id FROM public.leases WHERE unit_id='${UNIT2}' LIMIT 1;`).value,
    start_date: '2026-06-01',
    end_date: '2027-12-31',
    monthly_rent: 3100,
    fields_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterExtend = psql(`SELECT count(*)::text || ',' || end_date::text FROM public.leases WHERE unit_id='${UNIT2}' GROUP BY end_date;`);
check(
  'lease extension updates the existing lease and does not insert another',
  extension.status === 0 && afterExtend.value === '1,2027-12-31',
  `${extension.stderr || ''} ${afterExtend.value}`.slice(0, 200),
);

const annex = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'annex-1',
    operation: 'import_annex',
    property_id: PROPERTY,
    unit_id: UNIT2,
    lease_id: psql(`SELECT id FROM public.leases WHERE unit_id='${UNIT2}' LIMIT 1;`).value,
    start_date: '2026-06-01',
    end_date: '2027-12-31',
    monthly_rent: 3150,
    fields_approved: true,
    contract_fields: { special_terms: 'נספח מאושר' },
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterAnnex = psql(`SELECT count(*)::text || ',' || monthly_rent::text FROM public.leases WHERE unit_id='${UNIT2}' GROUP BY monthly_rent;`);
check(
  'annex updates the existing lease',
  annex.status === 0 && afterAnnex.value === '1,3150',
  `${annex.stderr || ''} ${afterAnnex.value}`.slice(0, 200),
);

const unit2Lease = psql(`SELECT id FROM public.leases WHERE unit_id='${UNIT2}' LIMIT 1;`);
const agreedEnd = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'agreed-end-1',
    operation: 'agreed_end',
    property_id: PROPERTY,
    unit_id: UNIT2,
    lease_id: unit2Lease.value,
    start_date: '2026-06-01',
    monthly_rent: 3150,
    agreed_end_date: '2026-11-30',
    agreed_end_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
const afterEnd = psql(`
SELECT (SELECT count(*) FROM public.leases WHERE unit_id='${UNIT2}')::text
 || ',' || (SELECT is_active::text FROM public.leases WHERE id='${unit2Lease.value}')
 || ',' || (SELECT coalesce(unit_status,'') FROM public.property_units WHERE id='${UNIT2}');
`);
check(
  'agreed end closes the existing lease without inserting a new one',
  agreedEnd.status === 0 && afterEnd.value === '1,false,available',
  `${agreedEnd.stderr || ''} ${afterEnd.value}`.slice(0, 200),
);

const replaceNoPrev = psql(
  `SELECT public.apply_lease_import_atomic('${JSON.stringify({
    idempotency_key: 'replace-no-prev',
    operation: 'replace_lease',
    property_id: PROPERTY,
    unit_id: UNIT,
    tenant_id: activeTenant.value,
    start_date: '2027-04-01',
    monthly_rent: 4300,
    agreed_end_date: '2027-03-31',
    agreed_end_approved: true,
  }).replace(/'/g, "''")}'::jsonb);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'replace lease without previous_lease_id is rejected',
  replaceNoPrev.status !== 0 && /previous lease required/.test(replaceNoPrev.stderr || ''),
  (replaceNoPrev.stderr || '').slice(0, 200),
);

const futureLeaseId = psql(`SELECT id FROM public.leases WHERE start_date='2027-06-01' LIMIT 1;`);
const cancelFuture = psql(
  `SELECT public.cancel_future_lease_atomic('${futureLeaseId.value}'::uuid, true, 'ביטול בדיקה');`,
  { role: 'authenticated', uid: MANAGER },
);
const cancelledReason = psql(`SELECT termination_reason FROM public.leases WHERE id='${futureLeaseId.value}';`);
check(
  'future cancellation marks the future lease cancelled',
  cancelFuture.status === 0 && cancelledReason.value === 'future_cancellation',
  `${cancelFuture.stderr || ''} ${cancelledReason.value}`.slice(0, 200),
);

const activateCancelled = psql(
  `SELECT public.activate_due_future_lease_atomic('${futureLeaseId.value}'::uuid, true);`,
  { role: 'authenticated', uid: MANAGER },
);
check(
  'cancelled future lease cannot be activated',
  activateCancelled.status !== 0,
  (activateCancelled.stderr || '').slice(0, 200),
);

const snapshotServer = psql(`SELECT (before_state ? 'lease')::text || ',' || (after_state ? 'unit')::text FROM public.lease_rental_history WHERE idempotency_key='replace-1';`);
check('history snapshots are built on the server', snapshotServer.value === 'true,true' || snapshotServer.value === 't,t', snapshotServer.value);

const zeroDeposit = psql(
  `SELECT public.apply_lease_contract_fields('${activeLease.value}'::uuid, '{"fields_approved":true,"security_deposit_amount":0,"index_linked":false}'::jsonb);`,
  { uid: MANAGER },
);
const zeroStored = psql(`SELECT security_deposit_amount::text || ',' || index_linked::text FROM public.leases WHERE id='${activeLease.value}';`);
check(
  'zero and false contract values are stored',
  zeroDeposit.status === 0 && (zeroStored.value === '0,false' || zeroStored.value === '0,f'),
  `${zeroDeposit.stderr || ''} ${zeroStored.value}`.slice(0, 200),
);

const blockedRpcRollback = psql(heldSql('supabase/migrations-held/20261223170000_lease_import_atomic_rpc_rollback_held.sql'));
check(
  'rpc rollback is blocked while history contains business records',
  blockedRpcRollback.status !== 0 && /contains business records/.test(blockedRpcRollback.stderr || ''),
  (blockedRpcRollback.stderr || '').slice(0, 200),
);

const rolledFields = psql(`DROP FUNCTION IF EXISTS public.apply_lease_contract_fields(uuid, jsonb);`);
check('contract fields rollback drops function', rolledFields.status === 0, (rolledFields.stderr || '').slice(0, 160));

psql(`ALTER TABLE public.lease_rental_history DISABLE TRIGGER lease_rental_history_no_update; DELETE FROM public.lease_rental_history; ALTER TABLE public.lease_rental_history ENABLE TRIGGER lease_rental_history_no_update;`);

const rolledRpc = psql(heldSql('supabase/migrations-held/20261223170000_lease_import_atomic_rpc_rollback_held.sql'));
const rpcGone = psql(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='apply_lease_import_atomic';`);
check('rpc rollback drops function', rolledRpc.status === 0 && rpcGone.value === '0', rpcGone.value);

const blockedHistoryRollback = psql(heldSql('supabase/migrations-held/20261223160000_lease_rental_history_rollback_held.sql'));
check('history rollback succeeds only after the table is empty', blockedHistoryRollback.status === 0, (blockedHistoryRollback.stderr || '').slice(0, 160));
const historyGone = psql(`SELECT to_regclass('public.lease_rental_history') IS NULL;`);
const leasesKept = psql(`SELECT count(*) FROM public.leases;`);
check('history rollback keeps leases', historyGone.value === 't' && Number(leasesKept.value) >= 2, leasesKept.value);

stop();
const failed = results.filter((row) => !row.ok);
console.log(failed.length ? `FAIL ${failed.length}` : `PASS ${results.length}/${results.length}`);
process.exit(failed.length ? 1 : 0);
