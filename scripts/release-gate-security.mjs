#!/usr/bin/env node
/**
 * Release gate: behavioral security checks.
 * Prefer deploy CLI anon RLS probes (scripts/smoke-queries/anon-rls-probes.sql).
 * Optional REST probes when NEXESTATE_ANON_KEY is a JWT anon key (publishable sb_* may 401).
 */
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';
import { resolveProdAnonJwt } from './lib/resolve-prod-anon-jwt.mjs';

const SUPABASE_URL = process.env.NEXESTATE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://ynpdtbgmbunntckqmcaf.supabase.co';
const ANON = resolveProdAnonJwt();
const remote = `--remote=${NEXESTATE_PROJECT_REF}`;

const fakeUuid = '00000000-0000-4000-8000-000000000001';

function anonDenied(err, rows) {
  if (err?.code === '42501' || err?.code === 'PGRST301') return true;
  return !err && Array.isArray(rows) && rows.length === 0;
}

function runAnonRlsSql() {
  let env;
  let repoRoot;
  try {
    ({ env, repoRoot } = buildSupabaseDeployEnv());
  } catch (e) {
    console.error('SKIP anon RLS SQL (no deploy env):', e.message);
    return null;
  }
  const r = spawnSync(
    'npx',
    ['supabase', 'db', 'query', remote, '--read-only', '-f', 'scripts/smoke-queries/anon-rls-probes.sql'],
    { cwd: repoRoot, env, encoding: 'utf8', shell: true },
  );
  if (r.status !== 0) return { ok: false, detail: (r.stderr || r.stdout || '').slice(0, 200) };
  const required = [
    'properties',
    'signing_links',
    'tenant_message_batches',
    'tenant_card_shares',
    'marketing_listings',
  ];
  const docTable = /"relname"\s*:\s*"tenant_document_files"/.test(r.stdout)
    ? 'tenant_document_files'
    : /"relname"\s*:\s*"document_files"/.test(r.stdout)
      ? 'document_files'
      : null;
  if (docTable) required.push(docTable);
  let rows = [];
  try {
    rows = JSON.parse(r.stdout)?.rows ?? [];
  } catch {
    return { ok: false, detail: 'could not parse RLS probe JSON' };
  }
  const byName = Object.fromEntries(rows.map((row) => [row.relname, row]));
  const ok = required.every((t) => byName[t]?.rls_on === true && (byName[t]?.policy_count ?? 0) >= 1);
  return { ok, detail: `${required.length} tables; missing=${required.filter((t) => !ok && !byName[t]?.rls_on).join(',')}` };
}

async function main() {
  let fail = 0;

  const sql = runAnonRlsSql();
  if (sql === null) {
    fail++;
  } else if (sql.ok) {
    console.log('PASS module tables RLS enabled with policies');
  } else {
    console.log(`FAIL anon RLS SQL ${sql.detail}`);
    fail++;
  }

  if (!ANON?.startsWith('eyJ')) {
    console.log('SKIP anon client probes (no JWT via resolve-prod-anon-jwt)');
    process.exit(fail ? 1 : 0);
  }

  const anon = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });

  const priv = await anon.from('properties').select('id').eq('id', fakeUuid);
  const hiddenOk = anonDenied(priv.error, priv.data);
  console.log(
    hiddenOk
      ? 'PASS anon client properties blocked (denied or empty)'
      : `FAIL anon property probe ${priv.error?.code ?? 'rows'}`,
  );
  if (!hiddenOk) fail++;

  const pubTry = await anon.from('properties').select('id').eq('visibility', 'private').limit(1);
  const noPrivateLeak = anonDenied(pubTry.error, pubTry.data);
  console.log(
    noPrivateLeak
      ? 'PASS anon client private visibility blocked'
      : `FAIL anon private leak ${pubTry.data?.length}`,
  );
  if (!noPrivateLeak) fail++;

  const signing = await anon.from('signing_links').select('id').limit(1);
  const signingOk = anonDenied(signing.error, signing.data);
  console.log(
    signingOk ? 'PASS anon signing_links not enumerable' : `FAIL signing_links ${signing.error?.code}`,
  );
  if (!signingOk) fail++;

  process.exit(fail ? 1 : 0);
}

main();