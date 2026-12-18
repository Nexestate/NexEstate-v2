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
 *        # DB flag support_inbound_ingest_disabled must also be explicit false or ingest stays off
 *
 * Environment (this script):
 *   C2_INBOUND_EDGE_URL — default http://127.0.0.1:54321/functions/v1/support-inbound-email
 *   RESEND_WEBHOOK_SIGNING_SECRET / RESEND_INBOUND_WEBHOOK_SECRET — same whsec_* as serve
 *   C2_INBOUND_INGEST_TEST=1 — expect quarantine/accept paths after kill-switch is off in serve env
 *
 * Behavior (matches `ingressPipeline` — signature before kill-switch / JSON):
 *   - OPTIONS is not required (webhook has no CORS)
 *   - unsigned POST → 401 `webhook_signature_invalid`
 *   - invalid signature → 401 (never reaches kill-switch)
 *   - Valid signature + default kill-switch → 200 `ingest_disabled_kill_switch`
 *
 * Usage:
 *   node scripts/local-c2-inbound-edge-http.mjs
 *   node scripts/local-c2-inbound-edge-http.test.mjs
 */
import { randomBytes } from 'node:crypto';
import {
  C2_INGRESS_STAGE_ORDER,
  sampleInboundEmailPayload,
  signResendWebhookBody,
} from './local-c2-inbound-edge-http-lib.mjs';

const EDGE = process.env.C2_INBOUND_EDGE_URL ?? 'http://127.0.0.1:54321/functions/v1/support-inbound-email';
const SECRET = process.env.RESEND_WEBHOOK_SIGNING_SECRET ?? process.env.RESEND_INBOUND_WEBHOOK_SECRET;

async function postCase(name, body, headers, expectStatus, assertJson) {
  const res = await fetch(EDGE, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  const statusOk = res.status === expectStatus;
  let assertOk = true;
  if (assertJson) {
    try {
      assertJson(json);
    } catch (e) {
      assertOk = false;
      console.log('FAIL assert', name, e instanceof Error ? e.message : e);
    }
  }
  const ok = statusOk && assertOk;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — status ${res.status}`, json.outcome ?? json.error ?? '');
  if (!ok) process.exitCode = 1;
  return { res, json };
}

async function main() {
  console.log('C2 ingress stage order (signature-first):', C2_INGRESS_STAGE_ORDER.join(' → '));

  let reachable = false;
  try {
    const opt = await fetch(EDGE, { method: 'OPTIONS' });
    reachable = true;
    if (opt.status === 405) {
      console.log('PASS OPTIONS not offered (no CORS webhook preflight) — status', opt.status);
    } else if (opt.status >= 400) {
      console.log('WARN OPTIONS status', opt.status);
    } else {
      console.log('PASS OPTIONS preflight — status', opt.status);
    }
  } catch {
    console.log('SKIP: local Edge not reachable at', EDGE);
    console.log('Start: npx supabase functions serve support-inbound-email --env-file .env.local');
    process.exit(0);
  }

  if (!reachable) return;

  await postCase(
    'unsigned rejected before kill-switch / JSON',
    '{}',
    {},
    401,
    (json) => {
      if (json.outcome !== 'webhook_signature_invalid') {
        throw new Error(`expected webhook_signature_invalid, got ${json.outcome ?? json.error}`);
      }
    },
  );

  if (!SECRET) {
    console.log('SKIP: signed cases — set RESEND_WEBHOOK_SIGNING_SECRET in env');
    process.exit(0);
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = sampleInboundEmailPayload();
  const evtId = `evt_http_${randomBytes(4).toString('hex')}`;
  const headers = signResendWebhookBody(SECRET, evtId, now, payload);

  await postCase(
    'tampered body rejected at verify_signature',
    `${payload.slice(0, -1)}}`,
    headers,
    401,
    (json) => {
      if (json.outcome !== 'webhook_signature_invalid') {
        throw new Error('tampered body must fail signature stage');
      }
    },
  );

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

  const freshHeaders = signResendWebhookBody(
    SECRET,
    `evt_http_${randomBytes(4).toString('hex')}`,
    now,
    payload,
  );
  await postCase('signed ingest path (kill-switch off in serve)', payload, freshHeaders, 200);
  console.log('C2 inbound edge HTTP smoke complete');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});