#!/usr/bin/env node
/**
 * Release gate: behavioral security checks.
 * Prefer deploy CLI anon RLS probes (scripts/smoke-queries/anon-rls-probes.sql).
 * Optional REST probes when NEXESTATE_ANON_KEY is a JWT anon key (publishable sb_* may 401).
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';
import { resolveProdAnonJwt } from './lib/resolve-prod-anon-jwt.mjs';

const SUPABASE_URL = process.env.NEXESTATE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://ynpdtbgmbunntckqmcaf.supabase.co';
const ANON = resolveProdAnonJwt();
const remote = `--remote=${NEXESTATE_PROJECT_REF}`;

const fakeUuid = '00000000-0000-4000-8000-000000000001';

async function rest(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { apikey: ANON, Authorization: `Bearer ${ANON}`, ...headers };
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let rows = [];
  try {
    rows = text ? JSON.parse(text) : [];
  } catch {
    /* */
  }
  return { status: res.status, rows, text: text.slice(0, 200) };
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

  if (!ANON) {
    console.log('SKIP REST anon probes (no NEXESTATE_ANON_KEY)');
    process.exit(fail ? 1 : 0);
  }

  const priv = await rest(`properties?select=id&id=eq.${fakeUuid}`);
  const hiddenOk =
    (priv.status === 200 && Array.isArray(priv.rows) && priv.rows.length === 0) ||
    priv.status === 406;
  console.log(
    hiddenOk
      ? 'PASS anon REST cannot read fake property UUID'
      : `FAIL anon property probe status=${priv.status}`,
  );
  if (!hiddenOk) fail++;

  const pubTry = await rest('properties?select=id&visibility=eq.private&limit=1');
  const noPrivateLeak =
    pubTry.status === 200 && Array.isArray(pubTry.rows) && pubTry.rows.length === 0;
  console.log(
    noPrivateLeak
      ? 'PASS anon REST private visibility list empty'
      : `FAIL anon may see private rows status=${pubTry.status} count=${pubTry.rows?.length}`,
  );
  if (!noPrivateLeak) fail++;

  const signing = await rest('signing_links?select=id&limit=1');
  const signingOk =
    (signing.status === 200 && Array.isArray(signing.rows) && signing.rows.length === 0) || signing.status === 401;
  console.log(
    signingOk ? 'PASS anon signing_links not enumerable' : `FAIL signing_links anon status=${signing.status}`,
  );
  if (!signingOk) fail++;

  process.exit(fail ? 1 : 0);
}

main();