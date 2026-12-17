/**
 * Sprint C2 — Inbound support email webhook (DEV scaffold).
 *
 * - verify_jwt=false at gateway; **Svix signature is mandatory** (fail-closed) before any processing.
 * - Ingest kill-switch defaults disabled; no production DB writes in this scaffold.
 * - In-memory dedupe by svix-id (local/dev only; production uses support_inbound_messages).
 *
 * Target Supabase project (when deployed): ynpdtbgmbunntckqmcaf — do not deploy without DNS/MX approval.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { interpretSupportInboundIngestDisabled } from '../_shared/supportInboundKillSwitch.ts';
import { verifySvixWebhookSignature } from '../../../src/lib/supportInbound/webhookSignature.ts';
import { createBoundedReplayStore, checkProviderEventReplay } from '../../../src/lib/supportInbound/replayProtection.ts';
import { processInboundEmailScaffold } from '../../../src/lib/supportInbound/processInboundEmail.ts';
import { buildSupportInboundAuditRecord, serializeAuditRecordForQueue } from '../../../src/lib/supportInbound/auditHooks.ts';

const replayStore = createBoundedReplayStore(2000);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const rawBody = await req.text();
  const signingSecret = Deno.env.get('RESEND_WEBHOOK_SIGNING_SECRET') ?? Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');

  const verified = await verifySvixWebhookSignature({
    rawBody,
    headers: req.headers,
    signingSecret,
  });

  if (!verified.ok) {
    const status = verified.reason === 'missing_secret' ? 503 : 401;
    const audit = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_signature_rejected',
        detail: { reason: verified.reason },
      }),
    );
    console.log('[support-inbound-email] signature rejected', audit);
    return jsonResponse({ error: 'webhook_signature_invalid', reason: verified.reason }, status);
  }

  const ingestDisabled = interpretSupportInboundIngestDisabled({
    envValue: Deno.env.get('SUPPORT_INBOUND_INGEST_DISABLED'),
    dbRowMissing: true,
  });

  if (ingestDisabled) {
    return jsonResponse({
      ok: true,
      outcome: 'ingest_disabled_kill_switch',
      eventId: verified.eventId,
      scaffold: true,
      note: 'Signature verified; ingest blocked by kill-switch (expected in C2 dev)',
    });
  }

  const replay = checkProviderEventReplay({
    eventId: verified.eventId,
    timestampSec: verified.timestampSec,
    store: replayStore,
  });

  if (!replay.ok) {
    const audit = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_duplicate_event',
        eventId: verified.eventId,
        detail: { reason: replay.reason },
      }),
    );
    console.log('[support-inbound-email] replay blocked', audit);
    return jsonResponse({
      ok: true,
      outcome: replay.reason,
      eventId: verified.eventId,
      scaffold: true,
    });
  }

  let payload: Parameters<typeof processInboundEmailScaffold>[0]['payload'];
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const processed = processInboundEmailScaffold({
    eventId: verified.eventId,
    payload,
  });

  if (!processed.ok) {
    const audit = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_loop_dropped',
        eventId: verified.eventId,
        detail: { reason: processed.loop.reason },
      }),
    );
    console.log('[support-inbound-email] loop drop', audit);
    return jsonResponse({
      ok: true,
      outcome: 'dropped_loop_risk',
      reason: processed.loop.reason,
      eventId: verified.eventId,
      scaffold: true,
    });
  }

  console.log('[support-inbound-email] audit', serializeAuditRecordForQueue(processed.audit));

  const outcome =
    processed.routing.route === 'quarantine'
      ? 'quarantined_stub'
      : 'accepted_stub';

  return jsonResponse({
    ok: true,
    outcome,
    eventId: processed.eventId,
    providerEmailId: processed.providerEmailId,
    thread: processed.thread,
    sender: processed.sender,
    routing: processed.routing,
    body: processed.body,
    attachments: processed.attachments,
    notification: processed.notification,
    type: payload.type ?? null,
    scaffold: true,
    note: 'No email sent; no DB persist in C2 dev scaffold',
  });
});