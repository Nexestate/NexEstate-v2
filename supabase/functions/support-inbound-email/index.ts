/**
 * Sprint C2 — Inbound support email webhook (DEV stub).
 *
 * - verify_jwt=false at gateway; **Svix signature is mandatory** (fail-closed).
 * - No Resend outbound sends. No production DB writes in this scaffold.
 * - In-memory dedupe by svix-id (local/dev only; production uses support_inbound_messages).
 *
 * Target Supabase project (when deployed): ynpdtbgmbunntckqmcaf — do not deploy without DNS/MX approval.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { verifySvixWebhookSignature } from '../../../src/lib/supportInbound/webhookSignature.ts';
import { matchInboundThread } from '../../../src/lib/supportInbound/threadMatching.ts';
import { evaluateInboundLoopRisk } from '../../../src/lib/supportInbound/loopPrevention.ts';

/** Module-scoped dedupe for local `supabase functions serve` — not durable across isolates. */
const seenProviderEventIds = new Set<string>();

const MAX_DEDUPE_CACHE = 2000;

type ResendInboundBody = {
  type?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[] | string;
    subject?: string;
    headers?: Record<string, string>;
    in_reply_to?: string | null;
    references?: string | null;
  };
};

function rememberEventId(eventId: string): boolean {
  if (seenProviderEventIds.has(eventId)) return false;
  seenProviderEventIds.add(eventId);
  if (seenProviderEventIds.size > MAX_DEDUPE_CACHE) {
    const first = seenProviderEventIds.values().next().value;
    if (first) seenProviderEventIds.delete(first);
  }
  return true;
}

function normalizeToList(value: string[] | string | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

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
    return jsonResponse({ error: 'webhook_signature_invalid', reason: verified.reason }, status);
  }

  if (!rememberEventId(verified.eventId)) {
    return jsonResponse({
      ok: true,
      outcome: 'duplicate_event',
      eventId: verified.eventId,
      scaffold: true,
    });
  }

  let payload: ResendInboundBody;
  try {
    payload = JSON.parse(rawBody) as ResendInboundBody;
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const data = payload.data ?? {};
  const emailHeaders = data.headers ?? {};
  const loop = evaluateInboundLoopRisk({
    headers: emailHeaders,
    from: data.from ?? null,
    references: data.references ?? undefined,
    ownedFromDomains: ['nexestate.co', 'resend.dev'],
  });

  if (!loop.allow) {
    return jsonResponse({
      ok: true,
      outcome: 'dropped_loop_risk',
      reason: loop.reason,
      eventId: verified.eventId,
      scaffold: true,
    });
  }

  const thread = matchInboundThread({
    toAddresses: normalizeToList(data.to),
    inReplyTo: data.in_reply_to ?? emailHeaders['in-reply-to'] ?? null,
    references: data.references ?? emailHeaders.references ?? null,
  });

  return jsonResponse({
    ok: true,
    outcome: 'accepted_stub',
    eventId: verified.eventId,
    providerEmailId: data.email_id ?? null,
    thread,
    type: payload.type ?? null,
    scaffold: true,
    note: 'No email sent; no DB persist in C2 dev scaffold',
  });
});