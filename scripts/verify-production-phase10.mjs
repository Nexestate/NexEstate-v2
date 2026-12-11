#!/usr/bin/env node
/**
 * Phase 10 production alignment — Git, GitHub Production deployment, Vercel bundle, Supabase migrations.
 * Target: nexestate.co + ynpdtbgmbunntckqmcaf only. Windows/PowerShell safe (argv arrays, no shell &).
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const SCHEMA_SQL = resolve('scripts/sql/verify-marketing-listing-attributes-columns.sql');
const WAVE_C_SQL = resolve('scripts/sql/verify-client-matching-wave-c.sql');

const SITE = 'https://www.nexestate.co';
const EXPECTED_MAIN_PREFIX = (process.env.EXPECTED_SHA ?? 'b58a6fd').slice(0, 7);
const REQUIRED_MIGRATIONS = [
  '20261220140000',
  '20261220141000',
  '20261220160000',
  '20261221120000',
  '20261222103000',
];

let fail = 0;
const pass = (l) => console.log(`PASS ${l}`);
const failLine = (l, d) => {
  console.log(`FAIL ${l}${d ? ` — ${d}` : ''}`);
  fail++;
};

function gitMainSha() {
  const r = spawnSync('git', ['fetch', 'origin', 'main'], { encoding: 'utf8', stdio: 'pipe' });
  void r;
  const rev = spawnSync('git', ['rev-parse', 'origin/main'], { encoding: 'utf8' });
  return rev.status === 0 ? rev.stdout.trim() : null;
}

const GH_DEPLOYMENTS_URL =
  'repos/Nexestate/NexEstate-v2/deployments?environment=Production&per_page=5';

function githubProdDeploymentSha() {
  const r = spawnSync(
    'gh',
    ['api', GH_DEPLOYMENTS_URL, '--jq', '.[0].sha'],
    { encoding: 'utf8', windowsHide: true },
  );
  return r.status === 0 ? r.stdout.trim() : null;
}

function githubRecentProdDeployments() {
  const r = spawnSync(
    'gh',
    ['api', GH_DEPLOYMENTS_URL, '--jq', '.[] | "\\(.sha[0:7]) \\(.created_at)"'],
    { encoding: 'utf8', windowsHide: true },
  );
  return r.status === 0 ? r.stdout.trim() : null;
}

async function fetchProdBundleJs() {
  const home = await fetch(SITE, { redirect: 'follow', signal: AbortSignal.timeout(25_000) });
  if (!home.ok) return { ok: false, reason: `home ${home.status}` };
  const html = await home.text();
  const m = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  if (!m) return { ok: false, reason: 'no index bundle in HTML' };
  const jsUrl = `${SITE}${m[1]}`;
  const js = await fetch(jsUrl, { signal: AbortSignal.timeout(25_000) });
  if (!js.ok) return { ok: false, reason: `bundle ${js.status}` };
  const body = await js.text();
  return { ok: true, jsUrl, body, bytes: body.length };
}

function prodMigrationList() {
  let env;
  let repoRoot;
  try {
    ({ env, repoRoot } = buildSupabaseDeployEnv());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
  const r = spawnSync('npx', ['supabase', 'migration', 'list', remote], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    stdio: 'pipe',
    shell: true,
    windowsHide: true,
  });
  if (r.status !== 0) {
    return { ok: false, error: (r.stderr || r.stdout || '').trim().slice(0, 500) };
  }
  return { ok: true, text: r.stdout || '' };
}

function prodSchemaProbeSql(sqlFile) {
  let env;
  let repoRoot;
  try {
    ({ env, repoRoot } = buildSupabaseDeployEnv());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
  const r = spawnSync(
    'npx',
    ['supabase', 'db', 'query', remote, '--yes', '--read-only', '-f', sqlFile],
    {
      cwd: repoRoot,
      env: { ...env, SUPABASE_YES: '1' },
      encoding: 'utf8',
      stdio: 'pipe',
      shell: true,
      windowsHide: true,
    },
  );
  if (r.status !== 0) {
    return { ok: false, error: (r.stderr || r.stdout || '').trim().slice(0, 600) };
  }
  return { ok: true, text: r.stdout || '' };
}

function prodSchemaProbe() {
  return prodSchemaProbeSql(SCHEMA_SQL);
}

async function main() {
  console.log('=== NexEstate Phase 10 production verify ===');
  console.log('Project ref:', NEXESTATE_PROJECT_REF);
  console.log('Expected main prefix:', EXPECTED_MAIN_PREFIX);

  const mainSha = gitMainSha();
  if (mainSha) pass(`git origin/main ${mainSha.slice(0, 7)} (${mainSha})`);
  else failLine('git origin/main');

  const depSha = githubProdDeploymentSha();
  const recent = githubRecentProdDeployments();
  if (recent) console.log('GitHub Production deployments (sha date):\n' + recent);
  if (depSha) {
    pass(`latest GitHub Production deployment ${depSha.slice(0, 7)}`);
    if (mainSha && depSha.slice(0, 7) !== mainSha.slice(0, 7)) {
      failLine(
        'production deployment SHA matches origin/main',
        `dep ${depSha.slice(0, 7)} vs main ${mainSha.slice(0, 7)}`,
      );
    } else if (mainSha) {
      pass('production deployment SHA matches origin/main');
    }
    const meetsBaseline = depSha.startsWith(EXPECTED_MAIN_PREFIX) || (mainSha && depSha.startsWith(mainSha.slice(0, 7)));
    if (meetsBaseline) pass(`deployment meets baseline prefix ${EXPECTED_MAIN_PREFIX}`);
    else failLine('deployment baseline', `got ${depSha.slice(0, 7)}`);
  } else {
    failLine('GitHub Production deployment (gh api)', 'is gh authenticated?');
  }

  const bundle = await fetchProdBundleJs();
  if (!bundle.ok) failLine('fetch production JS bundle', bundle.reason);
  else {
    pass(`production bundle ${bundle.jsUrl} (${bundle.bytes} bytes)`);
    const phase10Markers = ['חיפוש חכם', 'MarketingAdvancedFilters', 'marketing_region'];
    const phase81Markers = ['עריכת מודעה לשיווק', 'marketingWizardEditService', 'MarketingCommercialFields'];
    const foundP10 = phase10Markers.filter((m) => bundle.body.includes(m));
    const found81 = phase81Markers.filter((m) => bundle.body.includes(m));
    if (foundP10.length >= 1) pass(`bundle phase10 markers (${foundP10.join(', ')})`);
    else failLine('bundle phase10 markers', phase10Markers.join(' | '));
    if (found81.length >= 1) pass(`bundle #81 markers (${found81.join(', ')})`);
    else console.log('INFO bundle #81 markers not on prod yet (merge PR #81)');
  }

  const mig = prodMigrationList();
  if (!mig.ok) failLine('supabase migration list', mig.error);
  else {
    for (const v of REQUIRED_MIGRATIONS) {
      if (mig.text.includes(v)) pass(`migration applied ${v}`);
      else failLine(`migration applied ${v}`);
    }
  }

  const schema = prodSchemaProbe();
  if (!schema.ok) failLine('marketing_listings attributes columns', schema.error);
  else {
    const cols = ['attributes', 'marketing_region', 'marketing_neighborhood'];
    for (const c of cols) {
      if (schema.text.includes(c)) pass(`column ${c} exists`);
      else failLine(`column ${c} exists`);
    }
  }

  const waveC = prodSchemaProbeSql(WAVE_C_SQL);
  if (!waveC.ok) failLine('wave C schema (matching_preferences + offers)', waveC.error);
  else {
    if (waveC.text.includes('matching_preferences')) pass('clients.matching_preferences exists');
    else failLine('clients.matching_preferences exists');
    if (waveC.text.includes('client_listing_offers')) pass('client_listing_offers table exists');
    else failLine('client_listing_offers table exists');
  }

  console.log(fail ? `\n${fail} check(s) failed` : '\nAll Phase 10 production checks passed');
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});