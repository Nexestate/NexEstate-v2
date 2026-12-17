#!/usr/bin/env node
/**
 * C2 inbound — optional HTTP smoke against **local** Edge only.
 * Never hits production (`ynpdtbgmbunntckqmcaf`) and never deploys functions.
 *
 * Prerequisites:
 *   1. Local Supabase stack + functions serve, e.g.:
 *        npx supabase functions serve support-inbound-email --env-file .env.local
 *   2. In `.env.local` (local only, not prod):
 *        RESEND_WEBHOOK_SIGNING_SECRET=whsec_...
 *        # Default: ingest blocked (kill-switch). For full pipeline path add:
 *        SUPPORT_INBOUND_INGEST_DISABLED=false
 *
 * Environment (this script):
 *   C2_INBOUND_EDGE_URL — default http://127.0.0.1:54321/functions/v1/support-inbound-email
 *   RESEND_WEBHOOK_SIGNING_SECRET / RESEND_INBOUND_WEBHOOK_SECRET — same whsec_* as serve
 *   C2_INBOUND_INGEST_TEST=1 — expect quarantine/accept paths after kill-switch is off in serve env
 *
 * Behavior:
 *   - OPTIONS/POST only; unsigned POST → 401
 *   - Valid signature + default kill-switch → 200 `ingest_disabled_kill_switch` (expected)
 *   - With C2_INBOUND_INGEST_TEST=1 and SUPPORT_INBOUND_INGEST_DISABLED=false in serve → pipeline case
 *
 * Usage:
 *   node scripts/local-c2-inbound-edge-http.mjs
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
    console.log('Start: npx supabase functions serve support-inbound-email --env-file .env.local');
    process.exit(0);
  }

  await postCase('unsigned rejected (signature before body processing)', '{}', {}, 401);

  if (!SECRET) {
    console.log('SKIP: signed cases — set RESEND_WEBHOOK_SIGNING_SECRET in env');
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
    const { json } = await postCase('signed + default kill-switch blocked', payload, headers, 200);
    if (json.outcome !== 'ingest_disabled_kill_switch') {
      console.log('FAIL expected ingest_disabled_kill_switch when ingest not explicitly enabled in serve');
      process.exitCode = 1;
    }
    console.log(
      'To exercise full pipeline: set SUPPORT_INBOUND_INGEST_DISABLED=false in functions serve env, then C2_INBOUND_INGEST_TEST=1',
    );
    return;
  }

  await postCase('signed ingest path (kill-switch off in serve)', payload, headers, 200);
  console.log('C2 inbound edge HTTP smoke complete');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});