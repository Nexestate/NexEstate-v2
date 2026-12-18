#!/usr/bin/env node
/**
 * Local-only tenant portal security checks against supabase_db_nexestate-v2.
 * Never points at Production. Never touches other docker projects.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CONTAINER = 'supabase_db_nexestate-v2';
const sqlPath = resolve('supabase/migrations-held/20261218120000_tenant_account_link_held.sql');

function psql(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'psql failed');
  }
  return (result.stdout || '').trim();
}

function assert(cond, label) {
  if (!cond) throw new Error(`FAIL ${label}`);
  console.log(`PASS ${label}`);
}

const inspect = spawnSync('docker', ['inspect', '-f', '{{.Name}} {{.State.Health.Status}}', CONTAINER], {
  encoding: 'utf8',
});
if (inspect.status !== 0 || !inspect.stdout.includes(CONTAINER)) {
  console.error('Local NexEstate DB container is not available.');
  process.exit(1);
}

const held = readFileSync(sqlPath, 'utf8');
psql(held);

const fn = psql(`select pg_get_functiondef('public.tenant_ids_for_auth_user()'::regprocedure);`);
assert(fn.includes('auth.uid()'), 'rpc uses auth.uid');
assert(fn.includes('email_confirmed_at'), 'rpc requires confirmed email');
assert(!fn.includes('profiles'), 'rpc does not match profiles.email');
assert(fn.includes('email_name_count'), 'rpc fail-closes on mixed names');

const grants = psql(`
  select coalesce(string_agg(grantee || ':' || privilege_type, ','), '')
  from information_schema.routine_privileges
  where routine_schema = 'public' and routine_name = 'tenant_ids_for_auth_user';
`);
assert(!grants.includes('anon:'), 'anon cannot execute tenant rpc');
assert(grants.includes('authenticated:EXECUTE') || grants.toLowerCase().includes('authenticated'), 'authenticated can execute tenant rpc');

const policies = psql(`
  select count(*) from pg_policies
  where schemaname = 'public' and policyname in (
    'tenants_select_self', 'leases_select_tenant', 'tenant_message_recipients_self_read'
  );
`);
assert(Number(policies) >= 2, 'tenant self-read policies exist');

const noJwt = psql(`select count(*) from public.tenant_ids_for_auth_user();`);
assert(noJwt === '0', 'rpc returns no tenants without auth.uid');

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
assert(anonExec.status !== 0, 'direct anon RPC is denied');

const leases = psql(`select count(*) from public.leases;`);
console.log(`local leases=${leases}`);
console.log('LOCAL TENANT SECURITY CHECKS COMPLETE');
