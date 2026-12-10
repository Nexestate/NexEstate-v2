#!/usr/bin/env node
/**
 * Read-only production checks for NexEstate (ynpdtbgmbunntckqmcaf / nexestate.co).
 * Requires: GH_TOKEN or gh auth, SUPABASE_URL + SUPABASE_SERVICE_ROLE or anon for read.
 */
import { execSync } from 'node:child_process';

const EXPECTED_MIN_SHA = process.env.EXPECTED_SHA?.slice(0, 7) ?? 'b58a6fd';
const SITE = 'https://nexestate.co';

function gh(cmd) {
  try {
    return execSync(`gh ${cmd}`, { encoding: 'utf8' }).trim();
  } catch (e) {
    return `ERR: ${e.message}`;
  }
}

async function fetchHead(url) {
  const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  return { status: res.status, url: res.url, headers: Object.fromEntries(res.headers) };
}

async function main() {
  console.log('=== NexEstate Production verify ===');
  console.log('Expected minimum main SHA prefix:', EXPECTED_MIN_SHA);

  const mainSha = gh('api repos/Nexestate/NexEstate-v2/commits/main --jq .sha').slice(0, 40);
  console.log('GitHub main SHA:', mainSha);

  const deployments = gh(
    'api repos/Nexestate/NexEstate-v2/deployments?environment=Production&per_page=5 --jq ".[].sha"',
  );
  console.log('Recent Production deployment SHAs (GitHub env):', deployments || '(none)');

  const head = await fetchHead(SITE);
  console.log('Site HEAD:', head.status, head.url);
  const vercelId = head.headers['x-vercel-id'] ?? head.headers['x-vercel-cache'];
  if (vercelId) console.log('Vercel trace/cache:', vercelId);

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  if (supabaseUrl && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const sql = encodeURIComponent(
      "select column_name from information_schema.columns where table_schema='public' and table_name='marketing_listings' and column_name='attributes'",
    );
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/`, { method: 'GET' }).catch(() => null);
    console.log(
      'Supabase schema: set SUPABASE — run MCP/SQL to confirm marketing_listings.attributes + public_marketing_listings view',
    );
    void res;
  } else {
    console.log('Supabase: skip schema probe (no service key in env)');
  }

  console.log('=== Done (manual: Vercel dashboard nexestate_v2 → Production deployment SHA) ===');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});