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
import { runSupportInboundIngress } from '../../../src/lib/supportInbound/ingressPipeline.ts';
import { createBoundedReplayStore } from '../../../src/lib/supportInbound/replayProtection.ts';

const replayStore = createBoundedReplayStore(2000);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const rawBody = await req.text();
  const signingSecret = Deno.env.get('RESEND_WEBHOOK_SIGNING_SECRET') ?? Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');

  const result = await runSupportInboundIngress({
    rawBody,
    headers: req.headers,
    signingSecret,
    ingestDisabledEnv: Deno.env.get('SUPPORT_INBOUND_INGEST_DISABLED'),
    replayStore,
  });

  if (result.auditJson) {
    const tag =
      result.stage === 'verify_signature'
        ? 'signature rejected'
        : result.stage === 'replay_guard'
          ? 'replay blocked'
          : result.stage === 'process_scaffold' && result.body.outcome === 'dropped_loop_risk'
            ? 'loop drop'
            : 'audit';
    console.log(`[support-inbound-email] ${tag}`, result.auditJson);
  }

  return jsonResponse(result.body, result.httpStatus);
});