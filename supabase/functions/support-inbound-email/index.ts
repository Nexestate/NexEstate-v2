/**
 * Sprint C2 — Inbound support email webhook.
 *
 * - verify_jwt=false at gateway; **Svix signature is mandatory** (fail-closed) before parse.
 * - Kill-switch: env SUPPORT_INBOUND_INGEST_DISABLED + support_runtime_flags (service_role). DB error → ingest off.
 * - Durable replay: INSERT support_inbound_messages (idempotency_key = svix-id) BEFORE business processing.
 *   Missing table / write error → 503 (no in-memory fallback).
 * - No email is sent. C1 support_reply_send_disabled remains conceptually true.
 *
 * Target Supabase project (when deployed): ynpdtbgmbunntckqmcaf — do not deploy without DNS/MX approval.
 */
import { createAdminClient } from '../_shared/supabase-admin.ts';
import { runSupportInboundIngress } from '../../../src/lib/supportInbound/ingressPipeline.ts';
import {
  asInboundServiceClient,
  createServiceRoleInboundRuntime,
  readSupportInboundIngestFlag,
} from '../../../src/lib/supportInbound/serviceRoleInbound.ts';
import {
  SUPPORT_INBOUND_MAX_BODY_BYTES,
  isDeclaredContentLengthTooLarge,
  isInboundBodyTooLarge,
} from '../../../src/lib/supportInbound/httpLimits.ts';
import { inboundWebhookResponse } from '../../../src/lib/supportInbound/webhookHttp.ts';

function webhookResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return webhookResponse({ ok: false, outcome: 'method_not_allowed', eventId: null }, 405);
  }

  if (isDeclaredContentLengthTooLarge(req.headers.get('content-length'), SUPPORT_INBOUND_MAX_BODY_BYTES)) {
    return webhookResponse(inboundWebhookResponse({ ok: false, outcome: 'payload_too_large' }), 413);
  }

  const rawBody = await req.text();
  if (isInboundBodyTooLarge(rawBody, SUPPORT_INBOUND_MAX_BODY_BYTES)) {
    return webhookResponse(inboundWebhookResponse({ ok: false, outcome: 'payload_too_large' }), 413);
  }

  const signingSecret = Deno.env.get('RESEND_WEBHOOK_SIGNING_SECRET') ?? Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');
  const ingestDisabledEnv = Deno.env.get('SUPPORT_INBOUND_INGEST_DISABLED');

  let ingestDb = { value: null as string | null, error: true, rowMissing: false };
  let runtime: ReturnType<typeof createServiceRoleInboundRuntime> | null = null;

  try {
    const admin = asInboundServiceClient(createAdminClient());
    ingestDb = await readSupportInboundIngestFlag(admin);
    runtime = createServiceRoleInboundRuntime(admin);
  } catch {
    ingestDb = { value: null, error: true, rowMissing: false };
    runtime = null;
  }

  const result = await runSupportInboundIngress({
    rawBody,
    headers: req.headers,
    signingSecret,
    ingestDisabledEnv,
    ingestDb,
    durableStore: runtime?.durableStore ?? {
      async claim() {
        return { ok: false, reason: 'store_unavailable' };
      },
      async complete() {
        return { ok: false };
      },
    },
    contextLookup: runtime?.contextLookup,
  });

  if (result.auditJson) {
    const tag =
      result.stage === 'verify_signature'
        ? 'signature rejected'
        : result.stage === 'durable_claim' || result.stage === 'replay_guard'
          ? 'replay blocked'
          : 'audit';
    console.log(`[support-inbound-email] ${tag}`, result.auditJson);
  }

  if (result.notification) {
    console.log('[support-inbound-email] notify', JSON.stringify(result.notification));
  }

  return webhookResponse(result.body, result.httpStatus);
});
