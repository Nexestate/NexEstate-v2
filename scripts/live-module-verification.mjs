#!/usr/bin/env node
/**
 * Post-deploy verification for nexestate.co (read-only / unauthenticated + optional broker QA).
 * Set NEXESTATE_QA_BROKER_EMAIL + NEXESTATE_QA_BROKER_PASSWORD for authenticated UI RPC probes (gitignored env).
 */
import { createClient } from '@supabase/supabase-js';
import { resolveProdAnonJwt } from './lib/resolve-prod-anon-jwt.mjs';

const SUPABASE_URL = 'https://ynpdtbgmbunntckqmcaf.supabase.co';
const SITE = 'https://www.nexestate.co';
const ANON = resolveProdAnonJwt();

let fail = 0;
const pass = (label) => console.log(`PASS ${label}`);
const failLine = (label, d) => {
  console.log(`FAIL ${label}${d ? ` ${d}` : ''}`);
  fail++;
};

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let rows = [];
  try {
    rows = text ? JSON.parse(text) : [];
  } catch {
    /* */
  }
  return { status: res.status, rows };
}

async function main() {
  const depRes = await fetch(
    'https://api.github.com/repos/Nexestate/NexEstate-v2/deployments?environment=Production&per_page=1',
    { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'nexestate-verify' } },
  );
  if (depRes.ok) {
    const [dep] = await depRes.json();
    const sha = dep?.sha?.slice(0, 7) ?? '?';
  const created = dep?.created_at ?? '?';
    pass(`github production deployment sha=${sha} at=${created}`);
  } else {
    failLine('github production deployment metadata');
  }

  const home = await fetch(SITE, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  home.ok ? pass(`site ${SITE} HTTP ${home.status}`) : failLine(`site ${SITE}`, String(home.status));

  if (!ANON?.startsWith('eyJ')) {
    failLine('anon JWT for REST probes');
  } else {
    const fake = '00000000-0000-4000-8000-000000000001';
    const priv = await rest(`properties?select=id&id=eq.${fake}`);
    priv.status === 200 && Array.isArray(priv.rows) && priv.rows.length === 0
      ? pass('anon REST fake property empty')
      : failLine('anon REST property probe', String(priv.status));

    const batches = await rest('tenant_message_batches?select=id&limit=1');
    batches.status === 200 && Array.isArray(batches.rows) && batches.rows.length === 0
      ? pass('anon cannot list tenant_message_batches')
      : failLine('tenant_message_batches anon', String(batches.status));

    const cards = await rest('tenant_card_shares?select=id&limit=1');
    cards.status === 200 && Array.isArray(cards.rows) && cards.rows.length === 0
      ? pass('anon cannot list tenant_card_shares')
      : failLine('tenant_card_shares anon', String(cards.status));
  }

  const msgEdge = await fetch(`${SUPABASE_URL}/functions/v1/send-tenant-messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  msgEdge.status === 401 ? pass('send-tenant-messages unauthenticated 401') : failLine('send-tenant-messages', String(msgEdge.status));

  const signEdge = await fetch(`${SUPABASE_URL}/functions/v1/complete-signing`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: 'invalid-probe' }),
  });
  [400, 404].includes(signEdge.status)
    ? pass(`complete-signing invalid token ${signEdge.status} (prod edge reachable)`)
    : failLine('complete-signing probe', String(signEdge.status));

  const qaEmail = process.env.NEXESTATE_QA_BROKER_EMAIL;
  const qaPass = process.env.NEXESTATE_QA_BROKER_PASSWORD;
  if (qaEmail && qaPass) {
    const client = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });
    const { error: authErr } = await client.auth.signInWithPassword({ email: qaEmail, password: qaPass });
    if (authErr) failLine('QA broker login', authErr.message);
    else {
      pass('QA broker authenticated');
      const { error: rpcErr } = await client.rpc('create_tenant_message_batch', {
        p_idempotency_key: `probe:${Date.now()}`,
        p_recipient_tenant_ids: ['00000000-0000-4000-8000-000000000099'],
        p_subject: 'probe',
        p_body: 'probe',
        p_channel: 'in_app',
      });
      rpcErr ? pass('messaging RPC denied without valid tenants (expected)') : failLine('messaging RPC should fail on fake tenant');
    }
  } else {
    console.log('SKIP authenticated module RPC (set NEXESTATE_QA_BROKER_EMAIL/PASSWORD for full UI path)');
  }

  console.log(fail ? '\nLive verification: fix before marketing GO.' : '\nLive verification: infra + privacy probes OK.');
  process.exit(fail ? 1 : 0);
}

main();