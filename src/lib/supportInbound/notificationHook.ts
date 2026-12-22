import type { InboundRoutingOutcome } from './unmatchedHandling.ts';

/** Internal ops hook — identifiers only, never email body/sender. Does not send mail. */
export type PlannedInboundNotification =
  | {
      kind: 'support_inbound_reply';
      inquiryId?: string;
      replyId?: string;
      ticketId?: string | null;
      eventId?: string;
    }
  | { kind: 'support_inbound_quarantine'; reason: string; eventId?: string }
  | { kind: 'support_inbound_signature_failure'; reason: string; eventId?: string | null }
  | null;

export function planInboundNotification(input: {
  routing: InboundRoutingOutcome;
  eventId?: string;
  inquiryId?: string | null;
  replyId?: string | null;
  ticketId?: string | null;
}): PlannedInboundNotification {
  if (input.routing.route === 'quarantine') {
    return {
      kind: 'support_inbound_quarantine',
      reason: input.routing.reason,
      eventId: input.eventId,
    };
  }

  if (input.routing.thread.kind === 'public_inquiry') {
    return {
      kind: 'support_inbound_reply',
      inquiryId: input.inquiryId ?? input.routing.thread.inquiryId,
      ticketId: input.ticketId ?? null,
      eventId: input.eventId,
    };
  }

  if (input.routing.thread.kind === 'outbound_reply') {
    return {
      kind: 'support_inbound_reply',
      replyId: input.replyId ?? input.routing.thread.replyId,
      inquiryId: input.inquiryId ?? undefined,
      ticketId: input.ticketId ?? null,
      eventId: input.eventId,
    };
  }

  return null;
}

export function planInboundSecurityNotification(input: {
  reason: string;
  eventId?: string | null;
}): PlannedInboundNotification {
  return {
    kind: 'support_inbound_signature_failure',
    reason: input.reason,
    eventId: input.eventId ?? null,
  };
}
