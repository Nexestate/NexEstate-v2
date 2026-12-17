/**
 * C2 Edge ingress ordering (shared with support-inbound-email).
 * Signature → kill-switch → replay → JSON parse → business scaffold.
 */
import { verifySvixWebhookSignature } from './webhookSignature';
import { interpretSupportInboundIngestDisabled } from './inboundKillSwitch';
import { checkProviderEventReplay, type ReplayStore } from './replayProtection';
import { processInboundEmailScaffold, type ResendInboundPayload } from './processInboundEmail';
import { buildSupportInboundAuditRecord, serializeAuditRecordForQueue } from './auditHooks';

export const SUPPORT_INBOUND_EDGE_STAGE_ORDER = [
  'verify_signature',
  'kill_switch',
  'replay_guard',
  'parse_json',
  'process_scaffold',
] as const;

export type SupportInboundIngressResult =
  | {
      stage: 'verify_signature';
      httpStatus: 401 | 503;
      body: { error: string; reason: string };
      auditJson: string;
    }
  | {
      stage: 'kill_switch';
      httpStatus: 200;
      body: {
        ok: true;
        outcome: 'ingest_disabled_kill_switch';
        eventId: string;
        scaffold: true;
        note: string;
      };
    }
  | {
      stage: 'replay_guard';
      httpStatus: 200;
      body: { ok: true; outcome: string; eventId: string; scaffold: true };
      auditJson: string;
    }
  | { stage: 'parse_json'; httpStatus: 400; body: { error: 'invalid_json' } }
  | {
      stage: 'process_scaffold';
      httpStatus: 200;
      body: Record<string, unknown>;
      auditJson?: string;
    };

export async function runSupportInboundIngress(input: {
  rawBody: string;
  headers: Headers | Record<string, string>;
  signingSecret: string | null | undefined;
  ingestDisabledEnv: string | null | undefined;
  replayStore: ReplayStore;
  nowSec?: number;
}): Promise<SupportInboundIngressResult> {
  const nowSec = input.nowSec;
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
      body: { error: 'webhook_signature_invalid', reason: verified.reason },
      auditJson,
    };
  }

  const ingestDisabled = interpretSupportInboundIngestDisabled({
    envValue: input.ingestDisabledEnv,
    dbRowMissing: true,
  });

  if (ingestDisabled) {
    return {
      stage: 'kill_switch',
      httpStatus: 200,
      body: {
        ok: true,
        outcome: 'ingest_disabled_kill_switch',
        eventId: verified.eventId,
        scaffold: true,
        note: 'Signature verified; ingest blocked by kill-switch (expected in C2 dev)',
      },
    };
  }

  const replay = checkProviderEventReplay({
    eventId: verified.eventId,
    timestampSec: verified.timestampSec,
    nowSec,
    store: input.replayStore,
  });

  if (!replay.ok) {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_duplicate_event',
        eventId: verified.eventId,
        detail: { reason: replay.reason },
      }),
    );
    return {
      stage: 'replay_guard',
      httpStatus: 200,
      body: {
        ok: true,
        outcome: replay.reason,
        eventId: verified.eventId,
        scaffold: true,
      },
      auditJson,
    };
  }

  let payload: ResendInboundPayload;
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return { stage: 'parse_json', httpStatus: 400, body: { error: 'invalid_json' } };
  }

  const processed = processInboundEmailScaffold({
    eventId: verified.eventId,
    payload,
  });

  if (!processed.ok) {
    const auditJson = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_loop_dropped',
        eventId: verified.eventId,
        detail: { reason: processed.loop.reason },
      }),
    );
    return {
      stage: 'process_scaffold',
      httpStatus: 200,
      body: {
        ok: true,
        outcome: 'dropped_loop_risk',
        reason: processed.loop.reason,
        eventId: verified.eventId,
        scaffold: true,
      },
      auditJson,
    };
  }

  const outcome = processed.routing.route === 'quarantine' ? 'quarantined_stub' : 'accepted_stub';

  return {
    stage: 'process_scaffold',
    httpStatus: 200,
    body: {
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
    },
    auditJson: serializeAuditRecordForQueue(processed.audit),
  };
}