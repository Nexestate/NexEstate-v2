#!/usr/bin/env node
/**
 * Module readiness gate (prod infra + privacy). Complements production-smoke.mjs.
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
const SUPABASE_URL = 'https://ynpdtbgmbunntckqmcaf.supabase.co';

let env;
let repoRoot;
try {
  ({ env, repoRoot } = buildSupabaseDeployEnv());
} catch (e) {
  console.error('FAIL deploy env', e.message);
  process.exit(2);
}

function q(file) {
  return spawnSync('npx', ['supabase', 'db', 'query', remote, '--read-only', '-f', file], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    shell: true,
  });
}

const checks = [];

// Edge messaging provider must not send without TENANT_MESSAGING_PROVIDER=resend
const edgeProbe = await fetch(`${SUPABASE_URL}/functions/v1/send-tenant-messages`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
});
checks.push({
  label: 'send-tenant-messages unauthenticated blocked',
  ok: edgeProbe.status === 401,
});

const r1 = q('scripts/smoke-queries/storage-buckets.sql');
checks.push({ label: 'tenant-documents bucket private', ok: r1.status === 0 && /tenant-documents/.test(r1.stdout) });

const r2 = q('scripts/smoke-queries/marketing-check.sql');
const rMsg = q('scripts/smoke-queries/tenant-messaging-tables.sql');
checks.push({
  label: 'marketing + tenant messaging/card tables',
  ok: r2.status === 0 && /true/.test(r2.stdout) && rMsg.status === 0 && /batches_ok.*true/.test(rMsg.stdout),
});

const r4 = spawnSync(
  'npx',
  ['supabase', 'functions', 'list', remote, '-o', 'json'],
  { cwd: repoRoot, env, encoding: 'utf8', shell: true },
);
checks.push({
  label: 'send-tenant-messages deployed',
  ok: r4.status === 0 && (r4.stdout || '').includes('send-tenant-messages'),
});

let fail = 0;
for (const c of checks) {
  console.log(c.ok ? `PASS ${c.label}` : `FAIL ${c.label}`);
  if (!c.ok) fail++;
}

console.log(
  fail
    ? '\nModule gate: fix before treating Vercel flags as live.'
    : '\nModule gate: infra OK — pair with release-gate-security.mjs after Vercel Production build (ae2f143+).',
);
process.exit(fail ? 1 : 0);