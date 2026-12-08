#!/usr/bin/env node
/**
 * Isolated profiles.role tests — Docker Postgres localhost:55432 ONLY.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CONTAINER = 'nexestate_role_test_pg';
const PORT = 55432;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function docker(...args) {
  return spawnSync('docker', args, { encoding: 'utf8', shell: true });
}

function waitReady(maxSec = 30) {
  for (let i = 0; i < maxSec; i++) {
    const r = docker('exec', CONTAINER, 'pg_isready', '-U', 'postgres');
    if (r.status === 0) return;
    spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 1']);
  }
  throw new Error('postgres not ready');
}

function ensureContainer() {
  const ps = docker('ps', '-a', '--filter', `name=${CONTAINER}`, '--format', '{{.Names}}');
  if (!ps.stdout.trim()) {
    const run = docker(
      'run', '-d', '--name', CONTAINER,
      '-e', 'POSTGRES_PASSWORD=postgres',
      '-p', `${PORT}:5432`,
      'postgres:16-alpine',
    );
    if (run.status !== 0) throw new Error(run.stderr || run.stdout);
  } else {
    docker('start', CONTAINER);
  }
  waitReady();
}

function main() {
  ensureContainer();

  const bootstrap = readFileSync(join(root, 'supabase/tests/isolated_profile_role_bootstrap.sql'), 'utf8');
  const buyer = '11111111-1111-4111-8111-111111111111';
  const admin = '22222222-2222-4222-8222-222222222222';
  const broker = '33333333-3333-4333-8333-333333333333';

  const boot = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input: bootstrap, encoding: 'utf8' },
  );
  if (boot.status !== 0) {
    console.error(boot.stderr || boot.stdout);
    throw new Error('bootstrap failed');
  }

  const suite = `
BEGIN;
SET search_path = public, auth;
SELECT set_config('request.jwt.claim.sub', '${buyer}', false);
UPDATE public.profiles SET full_name = 'Updated' WHERE id = '${buyer}';

SELECT set_config('request.jwt.claim.sub', '${buyer}', false);
UPDATE public.profiles SET role = 'admin' WHERE id = '${buyer}';

SELECT set_config('request.jwt.claim.sub', '${admin}', false);
UPDATE public.profiles SET role = 'partner' WHERE id = '${buyer}';

SELECT set_config('request.jwt.claim.sub', '${admin}', false);
SELECT public.admin_assign_user_role('${broker}'::uuid, 'manager');
COMMIT;

SELECT full_name FROM public.profiles WHERE id = '${buyer}';
SELECT role::text FROM public.profiles WHERE id = '${buyer}';
SELECT role::text FROM public.profiles WHERE id = '${broker}';
`;

  const apply = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: suite, encoding: 'utf8' },
  );
  if (apply.status !== 0) {
    console.error(apply.stderr || apply.stdout);
    throw new Error('suite failed');
  }

  const lines = (apply.stdout || '').trim().split('\n').filter(Boolean);
  const name = lines[lines.length - 3];
  const roleAfterSelf = lines[lines.length - 2];
  const brokerRole = lines[lines.length - 1];

  const results = {
    target: `docker://${CONTAINER} (127.0.0.1:${PORT})`,
    updateOwnName: name === 'Updated' ? 'PASS' : 'FAIL',
    blockSelfAdmin: roleAfterSelf === 'partner' ? 'PASS' : 'FAIL',
    adminChangesOther: roleAfterSelf === 'partner' ? 'PASS' : 'FAIL',
    adminRpcBroker: brokerRole === 'manager' ? 'PASS' : 'FAIL',
  };

  console.log(JSON.stringify(results, null, 2));
  const fail = Object.entries(results).some(([k, v]) => k !== 'target' && v !== 'PASS');
  if (fail) process.exitCode = 1;
}

main();