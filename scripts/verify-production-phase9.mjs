#!/usr/bin/env node
/**
 * Phase 9 production alignment — Git, Vercel bundle markers, Supabase anon probes.
 * Target: nexestate.co + ynpdtbgmbunntckqmcaf only.
 */
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { resolveProdAnonJwt } from './lib/resolve-prod-anon-jwt.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const SITE = 'https://www.nexestate.co';
const SUPABASE_URL = `https://${NEXESTATE_PROJECT_REF}.supabase.co`;
const EXPECTED_MIN_SHA_PREFIXES = ['e34b5ca', 'a266ef6'];

let fail = 0;
const pass = (l) => console.log(`PASS ${l}`);
const failLine = (l, d) => {
  console.log(`FAIL ${l}${d ? ` ${d}` : ''}`);
  fail++;
};

function gitMainSha() {
  const r = spawnSync('git', ['rev-parse', 'origin/main'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

async function githubProdDeployment() {
  const r = spawnSync(
    'gh',
    ['api', 'repos/Nexestate/NexEstate-v2/deployments?environment=Production&per_page=1', '--jq', '.[0].sha'],
    { encoding: 'utf8' },
  );
  return r.status === 0 ? r.stdout.trim() : null;
}

async function bundleMarkers() {
  const home = await fetch(SITE, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!home.ok) return { ok: false };
  const html = await home.text();
  const m = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  if (!m) return { ok: false, reason: 'no bundle' };
  const js = await fetch(`${SITE}${m[1]}`, { signal: AbortSignal.timeout(20000) });
  const body = await js.text();
  const markers = ['property-media-private', 'nexestate-private', 'פרסום למכרז מתוכנן'];
  const missing = markers.filter((x) => !body.includes(x));
  return { ok: missing.length === 0, missing };
}

async function main() {
  const mainSha = gitMainSha();
  if (mainSha) pass(`git origin/main ${mainSha.slice(0, 7)}`);
  else failLine('git origin/main');

  const depSha = await githubProdDeployment();
  if (depSha) {
    const ok = EXPECTED_MIN_SHA_PREFIXES.some((p) => depSha.startsWith(p));
    (ok ? pass : failLine)(`github production deployment ${depSha.slice(0, 7)}`);
  } else failLine('github production deployment (gh api)');

  const bundle = await bundleMarkers();
  bundle.ok ? pass('vercel bundle contains phase9 markers (#71/#72)') : failLine('vercel bundle', bundle.missing?.join(',') ?? bundle.reason);

  const anon = resolveProdAnonJwt();
  if (!anon?.startsWith('eyJ')) failLine('prod anon jwt');
  else {
    const client = createClient(SUPABASE_URL, anon, { auth: { persistSession: false } });
    const priv = await client.storage.from('property-media-private').list('00000000-0000-4000-8000-000000000001');
    const blocked = Boolean(priv.error) || (priv.data ?? []).length === 0;
    blocked ? pass('anon cannot list private media bucket') : failLine('anon private bucket list');
  }

  const edge = await fetch(`${SUPABASE_URL}/functions/v1/save-integration-connection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  edge.status === 401 ? pass('save-integration-connection reachable (401 w/o auth)') : failLine('edge save-integration', String(edge.status));

  console.log(fail ? `\n${fail} check(s) failed` : '\nAll Phase 9 production alignment checks passed');
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});