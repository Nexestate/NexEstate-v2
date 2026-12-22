import type { InboundRoutingOutcome } from './unmatchedHandling.ts';
import type { InboundThreadMatch } from './threadMatching.ts';
import { redactInboundPii } from './piiRedact.ts';

export type SupportInboundAuditEvent =
  | 'inbound_signature_rejected'
  | 'inbound_duplicate_event'
  | 'inbound_loop_dropped'
  | 'inbound_quarantined'
  | 'inbound_accepted'
  | 'inbound_persist_failed'
  | 'inbound_store_unavailable';

export type SupportInboundAuditRecord = {
  event: SupportInboundAuditEvent;
  at: string;
  eventId: string | null;
  providerEmailId: string | null;
  thread: InboundThreadMatch | null;
  routing: InboundRoutingOutcome | null;
  detail: Record<string, unknown>;
};

export function buildSupportInboundAuditRecord(input: {
  event: SupportInboundAuditEvent;
  eventId?: string | null;
  providerEmailId?: string | null;
  thread?: InboundThreadMatch | null;
  routing?: InboundRoutingOutcome | null;
  detail?: Record<string, unknown>;
  at?: string;
}): SupportInboundAuditRecord {
  return {
    event: input.event,
    at: input.at ?? new Date().toISOString(),
    eventId: input.eventId ?? null,
    providerEmailId: input.providerEmailId ?? null,
    thread: input.thread ?? null,
    routing: input.routing ?? null,
    detail: (redactInboundPii(input.detail ?? {}) as Record<string, unknown>) ?? {},
  };
}

/** Persist-ready JSON with PII redacted (no subject/body/email). */
export function serializeAuditRecordForQueue(record: SupportInboundAuditRecord): string {
  return JSON.stringify(redactInboundPii(record));
}
