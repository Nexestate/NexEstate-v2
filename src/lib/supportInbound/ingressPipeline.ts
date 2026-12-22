/**
 * C2 Edge ingress ordering (shared with support-inbound-email).
 * Size → signature → kill-switch → stale/parse → durable claim → process/persist.
 */
import { verifySvixWebhookSignature } from './webhookSignature.ts';
import { interpretSupportInboundIngestDisabled } from './inboundKillSwitch.ts';
import { isStaleProviderEvent } from './replayProtection.ts';
import { processInboundEmailScaffold, type ResendInboundPayload } from './processInboundEmail.ts';
import { buildSupportInboundAuditRecord, serializeAuditRecordForQueue } from './auditHooks.ts';
import { inboundWebhookResponse, type SupportInboundWebhookResponse } from './webhookHttp.ts';
import { isInboundBodyTooLarge } from './httpLimits.ts';
import {
  SUPPORT_INBOUND_PROVIDER,
  type DurableInboundEventStore,
} from './durableStore.ts';
import { resolveInboundContext, type InboundContextLookup } from './contextLookup.ts';
import { matchInboundThread } from './threadMatching.ts';
import { planInboundSecurityNotification } from './notificationHook.ts';

export const SUPPORT_INBOUND_EDGE_STAGE_ORDER = [
  'body_size',
  'verify_signature',
  'kill_switch',
  'replay_guard',
  'parse_json',
  'durable_claim',
  'process_persist',
] as const;

export type SupportInboundIngressResult = {
  stage:
    | 'body_size'
    | 'verify_signature'
    | 'kill_switch'
    | 'replay_guard'
    | 'parse_json'
    | 'durable_claim'
    | 'process_persist';
  httpStatus: number;
  body: SupportInboundWebhookResponse;
  auditJson?: string;
  notification?: unknown;
};

function toList(value: string[] | string | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export async function runSupportInboundIngress(input: {
  rawBody: string;
  headers: Headers | Record<string, string>;
  signingSecret: string | null | undefined;
  ingestDisabledEnv: string | null | undefined;
  ingestDb?: {
    value?: string | null;
    error?: boolean;
    rowMissing?: boolean;
  };
  durableStore: DurableInboundEventStore;
  contextLookup?: InboundContextLookup;
  nowSec?: number;
}): Promise<SupportInboundIngressResult> {
  const nowSec = input.nowSec;

  if (isInboundBodyTooLarge(input.rawBody)) {
    return {
      stage: 'body_size',
      httpStatus: 413,
      body: inboundWebhookResponse({ ok: false, outcome: 'payload_too_large' }),
    };
  }

  const verified = await verifySvixWebhookSignature({
    rawBody: input.rawBody,
    headers: input.headers,
    signingSecret: input.signingSecret,
    nowSec,
  });

  if (!verified.ok) {
    const status = verified.reason === 'missing_secret' ? 503 : 401;
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_signature_rejected',
        detail: { reason: verified.reason },
      }),
    );
    return {
      stage: 'verify_signature',
      httpStatus: status,
      body: inboundWebhookResponse({ ok: false, outcome: 'webhook_signature_invalid' }),
      auditJson,
      notification: planInboundSecurityNotification({ reason: verified.reason }),
    };
  }

  const ingestDisabled = interpretSupportInboundIngestDisabled({
    envValue: input.ingestDisabledEnv,
    dbValue: input.ingestDb?.value ?? null,
    dbError: input.ingestDb ? Boolean(input.ingestDb.error) : true,
    dbRowMissing: input.ingestDb ? Boolean(input.ingestDb.rowMissing) : true,
  });

  if (ingestDisabled) {
    return {
      stage: 'kill_switch',
      httpStatus: 200,
      body: inboundWebhookResponse({
        ok: true,
        outcome: 'ingest_disabled_kill_switch',
        eventId: verified.eventId,
      }),
    };
  }

  if (isStaleProviderEvent({ timestampSec: verified.timestampSec, nowSec })) {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_duplicate_event',
        eventId: verified.eventId,
        detail: { reason: 'stale_event' },
      }),
    );
    return {
      stage: 'replay_guard',
      httpStatus: 200,
      body: inboundWebhookResponse({ ok: true, outcome: 'stale_event', eventId: verified.eventId }),
      auditJson,
    };
  }

  let payload: ResendInboundPayload;
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return {
      stage: 'parse_json',
      httpStatus: 400,
      body: inboundWebhookResponse({ ok: false, outcome: 'invalid_json', eventId: verified.eventId }),
    };
  }

  const claim = await input.durableStore.claim({
    provider: SUPPORT_INBOUND_PROVIDER,
    eventId: verified.eventId,
  });

  if (!claim.ok && claim.reason === 'store_unavailable') {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_store_unavailable',
        eventId: verified.eventId,
        detail: { reason: 'store_unavailable' },
      }),
    );
    return {
      stage: 'durable_claim',
      httpStatus: 503,
      body: inboundWebhookResponse({
        ok: false,
        outcome: 'replay_store_unavailable',
        eventId: verified.eventId,
      }),
      auditJson,
    };
  }

  if (!claim.ok) {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_duplicate_event',
        eventId: verified.eventId,
        detail: { reason: 'duplicate_event' },
      }),
    );
    return {
      stage: 'durable_claim',
      httpStatus: 200,
      body: inboundWebhookResponse({
        ok: true,
        outcome: 'duplicate_event',
        eventId: verified.eventId,
      }),
      auditJson,
    };
  }

  const data = payload.data ?? {};
  const emailHeaders = data.headers ?? {};
  let thread = matchInboundThread({
    toAddresses: toList(data.to),
    inReplyTo: data.in_reply_to ?? emailHeaders['in-reply-to'] ?? null,
    references: data.references ?? emailHeaders.references ?? null,
  });

  let senderContext;
  let resolved:
    | {
        reply: Awaited<ReturnType<InboundContextLookup['loadReply']>>;
        inquiry: Awaited<ReturnType<InboundContextLookup['loadInquiry']>>;
        ticket: Awaited<ReturnType<InboundContextLookup['loadTicket']>>;
        thread: typeof thread;
      }
    | undefined;

  if (input.contextLookup) {
    const looked = await resolveInboundContext({
      thread,
      inReplyTo: data.in_reply_to ?? emailHeaders['in-reply-to'] ?? null,
      references: data.references ?? emailHeaders.references ?? null,
      lookup: input.contextLookup,
    });
    if (!looked.ok) {
      return {
        stage: 'process_persist',
        httpStatus: 503,
        body: inboundWebhookResponse({
          ok: false,
          outcome: 'context_lookup_failed',
          eventId: verified.eventId,
        }),
      };
    }
    thread = looked.thread;
    senderContext = looked.senderContext;
    resolved = {
      reply: looked.reply,
      inquiry: looked.inquiry,
      ticket: looked.ticket,
      thread: looked.thread,
    };
  }

  const processed = processInboundEmailScaffold({
    eventId: verified.eventId,
    payload,
    senderContext,
    resolved,
  });

  if (!processed.ok) {
    const completeDrop = await input.durableStore.complete({
      provider: SUPPORT_INBOUND_PROVIDER,
      eventId: verified.eventId,
      row: {
        quarantine_reason: processed.loop.reason,
        audit_detail: { outcome: 'dropped_loop_risk' },
      },
    });
    if (!completeDrop.ok) {
      return {
        stage: 'process_persist',
        httpStatus: 503,
        body: inboundWebhookResponse({
          ok: false,
          outcome: 'persist_failed',
          eventId: verified.eventId,
        }),
      };
    }
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_loop_dropped',
        eventId: verified.eventId,
        detail: { reason: processed.loop.reason },
      }),
    );
    return {
      stage: 'process_persist',
      httpStatus: 200,
      body: inboundWebhookResponse({
        ok: true,
        outcome: 'dropped_loop_risk',
        eventId: verified.eventId,
      }),
      auditJson,
    };
  }

  const mapped = processed.ticketMap.mapped
    ? processed.ticketMap
    : { inquiryId: null, replyId: null, ticketId: null };

  const complete = await input.durableStore.complete({
    provider: SUPPORT_INBOUND_PROVIDER,
    eventId: verified.eventId,
    row: {
      provider_email_id: processed.providerEmailId,
      reply_id: mapped.replyId,
      inquiry_id: mapped.inquiryId,
      ticket_id: mapped.ticketId,
      from_email: processed.fromEmail,
      subject: processed.subject,
      body_text: processed.body.bodyText,
      body_html: processed.body.bodyHtml,
      thread_match_kind: processed.thread.kind,
      thread_match_via: 'via' in processed.thread ? processed.thread.via : null,
      quarantine_reason: processed.routing.route === 'quarantine' ? processed.routing.reason : null,
      attachment_meta: processed.attachments.attachments,
      audit_detail: processed.audit.detail,
    },
  });

  if (!complete.ok) {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_persist_failed',
        eventId: verified.eventId,
        detail: { reason: 'persist_failed' },
      }),
    );
    return {
      stage: 'process_persist',
      httpStatus: 503,
      body: inboundWebhookResponse({
        ok: false,
        outcome: 'persist_failed',
        eventId: verified.eventId,
      }),
      auditJson,
    };
  }

  const outcome = processed.routing.route === 'quarantine' ? 'quarantined' : 'accepted';

  return {
    stage: 'process_persist',
    httpStatus: 200,
    body: inboundWebhookResponse({
      ok: true,
      outcome,
      eventId: processed.eventId,
    }),
    auditJson: serializeAuditRecordForQueue(processed.audit),
    notification: processed.notification,
  };
}
