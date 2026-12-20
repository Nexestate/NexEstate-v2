#!/usr/bin/env node
/**
 * Applies auth_uid_only held migration on local NexEstate DB and runs negative tests.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CONTAINER = 'supabase_db_nexestate-v2';
const sqlPath = resolve('supabase/migrations-held/20261219140000_tenant_auth_uid_only_held.sql');

function psql(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql, encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'psql failed');
  return (result.stdout || '').trim();
}

function assert(cond, label) {
  if (!cond) throw new Error(`FAIL ${label}`);
  console.log(`PASS ${label}`);
}

const inspect = spawnSync('docker', ['inspect', '-f', '{{.Name}}', CONTAINER], { encoding: 'utf8' });
if (inspect.status !== 0) {
  console.error('Start local stack: supabase start (NexEstate worktree)');
  process.exit(1);
}

psql(readFileSync(sqlPath, 'utf8'));

const fn = psql(`select pg_get_functiondef('public.tenant_ids_for_auth_user()'::regprocedure);`);
assert(fn.includes('auth_user_id'), 'rpc uses tenants.auth_user_id');
assert(fn.includes('auth.uid()'), 'rpc uses auth.uid()');
assert(!fn.includes('profiles.email'), 'rpc does not match profiles.email');
assert(!fn.includes('lower(t.email'), 'rpc does not match tenant email');

const anonExec = spawnSync(
  'docker',
  [
    'exec',
    '-i',
    CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    'SET ROLE anon; SELECT * FROM public.tenant_ids_for_auth_user();',
  ],
  { encoding: 'utf8' },
);
assert(anonExec.status !== 0, 'direct anon RPC denied');

const noJwt = psql(`select count(*) from public.tenant_ids_for_auth_user();`);
assert(noJwt === '0', 'rpc returns 0 without jwt context');

console.log('LOCAL AUTH_UID TENANT SECURITY CHECKS COMPLETE');