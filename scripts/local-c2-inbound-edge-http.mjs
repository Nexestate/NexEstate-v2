#!/usr/bin/env node
/**
 * C2 inbound — optional HTTP smoke against local Edge (supabase functions serve).
 * Never hits production ynpdtbgmbunntckqmcaf.
 *
 * Prereqs:
 *   - npx supabase functions serve support-inbound-email --env-file .env.local
 *   - RESEND_WEBHOOK_SIGNING_SECRET in env (whsec_*)
 *   - C2_INBOUND_INGEST_TEST=1 to set SUPPORT_INBOUND_INGEST_DISABLED=false for pipeline path
 *
 * Usage: node scripts/local-c2-inbound-edge-http.mjs
 */
import { createHmac, randomBytes } from 'node:crypto';

const EDGE = process.env.C2_INBOUND_EDGE_URL ?? 'http://127.0.0.1:54321/functions/v1/support-inbound-email';
const SECRET = process.env.RESEND_WEBHOOK_SIGNING_SECRET ?? process.env.RESEND_INBOUND_WEBHOOK_SECRET;

function signBody(secret, svixId, timestampSec, rawBody) {
  const raw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const key = Buffer.from(raw, 'base64');
  const signed = `${svixId}.${timestampSec}.${rawBody}`;
  const sig = createHmac('sha256', key).update(signed, 'utf8').digest('base64');
  return {
    'svix-id': svixId,
    'svix-timestamp': String(timestampSec),
    'svix-signature': `v1,${sig}`,
  };
}

async function postCase(name, body, headers, expectStatus) {
  const res = await fetch(EDGE, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  const ok = res.status === expectStatus;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — status ${res.status}`, json.outcome ?? json.error ?? '');
  if (!ok) process.exitCode = 1;
  return { res, json };
}

async function main() {
  try {
    await fetch(EDGE, { method: 'OPTIONS' });
  } catch {
    console.log('SKIP: local Edge not reachable at', EDGE);
    console.log('Start: npx supabase functions serve support-inbound-email');
    process.exit(0);
  }

  await postCase('unsigned rejected', '{}', {}, 401);

  if (!SECRET) {
    console.log('SKIP: signed cases — set RESEND_WEBHOOK_SIGNING_SECRET');
    process.exit(0);
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    type: 'email.received',
    data: {
      email_id: `em_${randomBytes(4).toString('hex')}`,
      from: 'visitor@example.com',
      to: ['support@nexestate.co'],
    },
  });
  const headers = signBody(SECRET, `evt_http_${randomBytes(4).toString('hex')}`, now, payload);
  const ingestEnabled = process.env.C2_INBOUND_INGEST_TEST === '1';
  if (!ingestEnabled) {
    const { json } = await postCase('signed + kill-switch', payload, headers, 200);
    if (json.outcome !== 'ingest_disabled_kill_switch') {
      console.log('FAIL expected ingest_disabled_kill_switch when C2_INBOUND_INGEST_TEST unset');
      process.exitCode = 1;
    }
    console.log('Set C2_INBOUND_INGEST_TEST=1 (and restart serve with SUPPORT_INBOUND_INGEST_DISABLED=false) for full pipeline HTTP.');
    return;
  }

  await postCase('signed ingest path', payload, headers, 200);
  console.log('C2 inbound edge HTTP smoke complete');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});