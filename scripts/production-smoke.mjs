#!/usr/bin/env node
/**
 * Production smoke (read-only / unauthenticated probes). No secrets logged.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const smokeDir = join(dirname(fileURLToPath(import.meta.url)), 'smoke-queries');

const SUPABASE_URL = process.env.NEXESTATE_SUPABASE_URL || 'https://ynpdtbgmbunntckqmcaf.supabase.co';
const remote = `--remote=${NEXESTATE_PROJECT_REF}`;

let env;
let repoRoot;
try {
  ({ env, repoRoot } = buildSupabaseDeployEnv());
} catch (e) {
  console.error('FAIL deploy env:', e.message);
  process.exit(2);
}

function dbQueryFile(name) {
  const file = join(smokeDir, name);
  const r = spawnSync('npx', ['supabase', 'db', 'query', remote, '--read-only', '-f', file], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
  return { ok: r.status === 0, out: (r.stdout || r.stderr || '').slice(0, 6000) };
}

const results = [];

async function httpProbe(label, url, opts = {}) {
  try {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
    results.push({ label, status: res.status, ok: opts.expect ? res.status === opts.expect : res.ok });
  } catch (err) {
    results.push({ label, status: 0, ok: false, err: String(err).slice(0, 120) });
  }
}

// Edge: notify-share without JWT → 401
await httpProbe('notify-share no JWT → 401', `${SUPABASE_URL}/functions/v1/notify-share`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
  expect: 401,
});

const buckets = dbQueryFile('storage-buckets.sql');
results.push({
  label: 'storage buckets incl tenant-documents',
  ok: buckets.ok && /tenant-documents/.test(buckets.out),
});
const tenantBlock = buckets.out.match(/"id"\s*:\s*"tenant-documents"[\s\S]*?}/);
results.push({ label: 'tenant-documents bucket exists', ok: !!tenantBlock });
results.push({
  label: 'tenant-documents not public',
  ok: !!tenantBlock && !/"public"\s*:\s*true/.test(tenantBlock[0]),
});

const mkt = dbQueryFile('marketing-check.sql');
results.push({ label: 'marketing_listings exists', ok: mkt.ok && /true/.test(mkt.out) });

const recon = dbQueryFile('reconciliation.sql');
results.push({ label: 'renew RPC functions present', ok: recon.ok && /renew_lease/.test(recon.out) });

const mig = dbQueryFile('migration-0712.sql');
results.push({ label: 'migration 20261207120000 recorded', ok: mig.ok && /20261207120000/.test(mig.out) });

const trig = dbQueryFile('profiles-triggers.sql');
results.push({ label: 'profiles role guard trigger', ok: trig.ok && /prevent_role/.test(trig.out) });

const fnList = spawnSync('npx', ['supabase', 'functions', 'list', remote, '-o', 'json'], {
  cwd: repoRoot,
  env,
  encoding: 'utf8',
  shell: true,
});
const slugs = fnList.stdout || '';
for (const slug of ['notify-share', 'send-tenant-messages', 'complete-signing', 'generate-agreement-pdf']) {
  results.push({ label: `edge ${slug} deployed`, ok: fnList.status === 0 && slugs.includes(slug) });
}

for (const r of results) {
  console.log(r.ok ? `PASS ${r.label}` : `FAIL ${r.label}`, r.status ?? '', r.err ?? '');
}
const failed = results.filter((r) => !r.ok).length;
process.exit(failed ? 1 : 0);