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

function psql(sql) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql + '\n', encoding: 'utf8', shell: false },
  );
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  return (r.stdout || '').trim();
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
    spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 4']);
  } else {
    docker('start', CONTAINER);
  }
}

function main() {
  ensureContainer();

  const sql = readFileSync(join(root, 'supabase/tests/isolated_profile_role_bootstrap.sql'), 'utf8');
  const apply = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8' },
  );
  if (apply.status !== 0) {
    console.error(apply.stderr || apply.stdout);
    throw new Error('bootstrap failed');
  }

  const buyer = '11111111-1111-4111-8111-111111111111';
  const admin = '22222222-2222-4222-8222-222222222222';
  const broker = '33333333-3333-4333-8333-333333333333';

  psql(`SELECT set_config('request.jwt.claim.sub', '${buyer}', true);`);
  psql(`UPDATE public.profiles SET full_name = 'Updated' WHERE id = '${buyer}';`);
  const name = psql(`SELECT full_name FROM public.profiles WHERE id = '${buyer}';`);

  psql(`UPDATE public.profiles SET role = 'admin' WHERE id = '${buyer}';`);
  const role = psql(`SELECT role::text FROM public.profiles WHERE id = '${buyer}';`);

  psql(`SELECT set_config('request.jwt.claim.sub', '${admin}', true);`);
  psql(`UPDATE public.profiles SET role = 'partner' WHERE id = '${buyer}';`);
  const afterAdmin = psql(`SELECT role::text FROM public.profiles WHERE id = '${buyer}';`);

  psql(`SELECT admin_assign_user_role('${broker}'::uuid, 'manager');`);
  const brokerRole = psql(`SELECT role::text FROM public.profiles WHERE id = '${broker}';`);

  const results = {
    target: `docker://${CONTAINER} (127.0.0.1:${PORT})`,
    updateOwnName: name === 'Updated' ? 'PASS' : 'FAIL',
    blockSelfAdmin: role === 'buyer' ? 'PASS' : 'FAIL',
    adminChangesOther: afterAdmin === 'partner' ? 'PASS' : 'FAIL',
    adminRpcBroker: brokerRole === 'manager' ? 'PASS' : 'FAIL',
  };

  console.log(JSON.stringify(results, null, 2));
  const fail = Object.entries(results).some(([k, v]) => k !== 'target' && v !== 'PASS');
  if (fail) process.exitCode = 1;
}

main();