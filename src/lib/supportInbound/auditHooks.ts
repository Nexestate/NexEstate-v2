import type { InboundRoutingOutcome } from './unmatchedHandling';
import type { InboundThreadMatch } from './threadMatching';

export type SupportInboundAuditEvent =
  | 'inbound_signature_rejected'
  | 'inbound_duplicate_event'
  | 'inbound_loop_dropped'
  | 'inbound_quarantined'
  | 'inbound_accepted_stub';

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
    detail: input.detail ?? {},
  };
}

/** Future: persist via service_role RPC / admin_action_audit — scaffold returns JSON only. */
export function serializeAuditRecordForQueue(record: SupportInboundAuditRecord): string {
  return JSON.stringify(record);
}