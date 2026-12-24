#!/usr/bin/env node
/**
 * Isolated Storage policy drill on Docker postgres:17.
 * Does not connect to production. Does not print secrets.
 *
 * Reproduces 42501 from broker_public_media_public_read, applies the held
 * helper migration, checks grants, then rolls back.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CONTAINER = 'nexestate-storage-policy-drill';
const PASSWORD = 'drill-local-only';
const heldSql = readFileSync('supabase/migrations-held/20261219130000_storage_policy_helper_held.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

const rollbackSql = readFileSync('supabase/migrations-held/20261219130000_storage_policy_helper_rollback_held.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

function docker(args, opts = {}) {
  return spawnSync('docker', args, { encoding: 'utf8', windowsHide: true, ...opts });
}

function lastLine(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

function psql(sql, { role } = {}) {
  const wrapped = role ? `SET ROLE ${role};\n${sql}` : sql;
  const result = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { encoding: 'utf8', windowsHide: true, input: wrapped },
  );
  return { ...result, value: lastLine(result.stdout) };
}

function stopContainer() {
  docker(['rm', '-f', CONTAINER]);
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

stopContainer();
const start = docker([
  'run', '-d', '--name', CONTAINER,
  '-e', `POSTGRES_PASSWORD=${PASSWORD}`,
  'postgres:17',
]);
if (start.status !== 0) {
  console.error('FAIL start postgres:17', (start.stderr || start.stdout || '').slice(0, 400));
  process.exit(1);
}

let ready = false;
for (let i = 0; i < 30; i += 1) {
  const ping = docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres']);
  if (ping.status === 0) {
    ready = true;
    break;
  }
  spawnSync(process.execPath, ['-e', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)'], {
    windowsHide: true,
  });
}
if (!ready) {
  console.error('FAIL postgres not ready');
  stopContainer();
  process.exit(1);
}

const bootstrap = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
GRANT USAGE ON SCHEMA public, storage, auth TO anon, authenticated;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT '11111111-1111-1111-1111-111111111111'::uuid $$;

CREATE TABLE public.broker_public_profiles (
  user_id uuid PRIMARY KEY,
  is_published boolean NOT NULL DEFAULT false
);
CREATE TABLE public.agency_public_profiles (
  owner_user_id uuid PRIMARY KEY,
  is_published boolean NOT NULL DEFAULT false
);
REVOKE ALL ON public.broker_public_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.agency_public_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.broker_public_profiles TO postgres;
GRANT ALL ON public.agency_public_profiles TO postgres;

INSERT INTO public.broker_public_profiles (user_id, is_published)
VALUES
  ('11111111-1111-1111-1111-111111111111', true),
  ('33333333-3333-3333-3333-333333333333', false);

CREATE OR REPLACE FUNCTION public.broker_public_media_user_id(p_path text)
RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT nullif(split_part(p_path, '/', 1), '')::uuid;
$$;
GRANT EXECUTE ON FUNCTION public.broker_public_media_user_id(text) TO anon, authenticated;

CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL,
  name text NOT NULL,
  UNIQUE (bucket_id, name)
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON storage.objects TO anon, authenticated;

INSERT INTO storage.objects (bucket_id, name) VALUES
  ('broker-public-media', '11111111-1111-1111-1111-111111111111/logo.png'),
  ('broker-public-media', '33333333-3333-3333-3333-333333333333/hidden.png'),
  ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/original.pdf'),
  ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/imports/q-he/original.pdf');

CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND (
      EXISTS (
        SELECT 1 FROM public.broker_public_profiles bpp
        WHERE bpp.user_id = public.broker_public_media_user_id(name) AND bpp.is_published = true
      )
      OR EXISTS (
        SELECT 1 FROM public.agency_public_profiles ap
        WHERE ap.owner_user_id = public.broker_public_media_user_id(name) AND ap.is_published = true
      )
    )
  );

CREATE POLICY ai_lease_imports_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ai-lease-imports'
    AND split_part(name, '/', 1) = (SELECT auth.uid())::text
  );

CREATE POLICY ai_lease_imports_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ai-lease-imports'
    AND split_part(name, '/', 1) = (SELECT auth.uid())::text
  );
`;

const boot = psql(bootstrap);
check('bootstrap isolated schema', boot.status === 0, boot.status === 0 ? '' : (boot.stderr || '').slice(0, 400));

const before = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports';`, { role: 'authenticated' });
const beforeFailed = before.status !== 0 && /42501|permission denied/i.test(`${before.stderr}\n${before.stdout}`);
check('reproduces 42501 before helper', beforeFailed, beforeFailed ? 'authenticated SELECT blocked' : `${before.stdout} ${before.stderr}`.slice(0, 300));

const grantsBefore = psql(`
SELECT has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT')::text
 || ',' || has_table_privilege('authenticated', 'public.agency_public_profiles', 'SELECT')::text;
`);
check('no SELECT grant before helper', grantsBefore.value === 'false,false', grantsBefore.value);

const applied = psql(heldSql);
check('apply held helper migration', applied.status === 0, applied.status === 0 ? '' : (applied.stderr || '').slice(0, 400));

const afterLease = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports';`, { role: 'authenticated' });
check(
  'ai-lease-imports readable after helper',
  afterLease.status === 0 && afterLease.value === '2',
  (afterLease.value || afterLease.stderr || '').slice(0, 200),
);

const anonRead = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports';`, { role: 'anon' });
check(
  'unauthenticated cannot read lease imports',
  anonRead.status === 0 && anonRead.value === '0',
  (anonRead.value || anonRead.stderr || '').slice(0, 200),
);

const anonInsert = psql(
  `INSERT INTO storage.objects (bucket_id, name) VALUES ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/imports/q-anon/original.pdf');`,
  { role: 'anon' },
);
check('unauthenticated cannot upload lease imports', anonInsert.status !== 0, (anonInsert.stderr || '').slice(0, 160));

const anonSession = psql(
  `SELECT count(*) FROM storage.objects WHERE name LIKE '%/session.json';`,
  { role: 'anon' },
);
check(
  'unauthenticated cannot read session drafts',
  anonSession.status === 0 && anonSession.value === '0',
  (anonSession.value || anonSession.stderr || '').slice(0, 200),
);

const hebrewName = psql(
  `SELECT count(*) FROM storage.objects WHERE name = '11111111-1111-1111-1111-111111111111/imports/q-he/original.pdf';`,
  { role: 'authenticated' },
);
check('hebrew original stored under technical ASCII key', hebrewName.status === 0 && hebrewName.value === '1', hebrewName.value);

const unpublished = psql(
  `SELECT count(*) FROM storage.objects WHERE name = '33333333-3333-3333-3333-333333333333/hidden.png';`,
  { role: 'anon' },
);
check('unpublished public media stays hidden', unpublished.status === 0 && unpublished.value === '0', unpublished.value);

const ownerUpload = psql(
  `INSERT INTO storage.objects (bucket_id, name) VALUES ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/imports/q-retry/original.pdf');`,
  { role: 'authenticated' },
);
const retryUpload = psql(
  `INSERT INTO storage.objects (bucket_id, name) VALUES ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/imports/q-retry/original.pdf');`,
  { role: 'authenticated' },
);
const retryCount = psql(
  `SELECT count(*) FROM storage.objects WHERE name = '11111111-1111-1111-1111-111111111111/imports/q-retry/original.pdf';`,
  { role: 'authenticated' },
);
check(
  'duplicate upload retry does not create a second object',
  ownerUpload.status === 0 && retryCount.value === '1',
  `first=${ownerUpload.status} retry=${retryUpload.status} count=${retryCount.value}`,
);

const afterPublic = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'broker-public-media';`, { role: 'authenticated' });
check(
  'published broker media readable after helper',
  afterPublic.status === 0 && afterPublic.value === '1',
  (afterPublic.value || afterPublic.stderr || '').slice(0, 200),
);

const grantsAfter = psql(`
SELECT has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT')::text
 || ',' || has_table_privilege('authenticated', 'public.agency_public_profiles', 'SELECT')::text;
`);
check('helper does not GRANT table SELECT', grantsAfter.value === 'false,false', grantsAfter.value);

const otherUser = psql(`
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT '22222222-2222-2222-2222-222222222222'::uuid $$;
`);
check('switch auth uid for foreign user', otherUser.status === 0);

const foreign = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports';`, { role: 'authenticated' });
check(
  'foreign user cannot read others lease imports',
  foreign.status === 0 && foreign.value === '0',
  (foreign.value || foreign.stderr || '').slice(0, 200),
);

const foreignInsert = psql(
  `INSERT INTO storage.objects (bucket_id, name) VALUES ('ai-lease-imports', '11111111-1111-1111-1111-111111111111/imports/q-foreign/original.pdf');`,
  { role: 'authenticated' },
);
check('foreign user cannot upload into another owner path', foreignInsert.status !== 0, (foreignInsert.stderr || '').slice(0, 160));

const rolled = psql(rollbackSql);
check('rollback helper and restore previous policy', rolled.status === 0, rolled.status === 0 ? '' : (rolled.stderr || '').slice(0, 400));

psql(`
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT '11111111-1111-1111-1111-111111111111'::uuid $$;
`);
const afterRollback = psql(`SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports';`, { role: 'authenticated' });
const rollbackBlocked = afterRollback.status !== 0 && /42501|permission denied/i.test(`${afterRollback.stderr}\n${afterRollback.stdout}`);
check('rollback restores 42501', rollbackBlocked, rollbackBlocked ? 'blocked again' : `${afterRollback.stdout} ${afterRollback.stderr}`.slice(0, 300));

const fnGone = psql(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname='public' AND p.proname='broker_or_agency_media_is_public';`);
check('helper function dropped on rollback', fnGone.value === '0', fnGone.value);

stopContainer();

const failed = results.filter((row) => !row.ok);
const reportDir = join(tmpdir(), 'nexestate-storage-policy-drill');
mkdirSync(reportDir, { recursive: true });
const reportPath = join(reportDir, 'REPORT.json');
writeFileSync(reportPath, JSON.stringify({ isolated: true, production: false, results }, null, 2));
console.log(`Report: ${reportPath}`);
process.exit(failed.length ? 1 : 0);
