import type { InboundRoutingOutcome } from './unmatchedHandling';

/** Future notifications-center integration — no inserts in C2 scaffold. */
export type PlannedInboundNotification =
  | { kind: 'support_inbound_reply'; inquiryId?: string; replyId?: string; ticketId?: string | null }
  | { kind: 'support_inbound_quarantine'; reason: string }
  | null;

export function planInboundNotification(input: {
  routing: InboundRoutingOutcome;
  scaffoldMode: boolean;
}): PlannedInboundNotification {
  if (input.scaffoldMode) return null;

  if (input.routing.route === 'quarantine') {
    return { kind: 'support_inbound_quarantine', reason: input.routing.reason };
  }

  if (input.routing.thread.kind === 'public_inquiry') {
    return { kind: 'support_inbound_reply', inquiryId: input.routing.thread.inquiryId };
  }

  if (input.routing.thread.kind === 'outbound_reply') {
    return { kind: 'support_inbound_reply', replyId: input.routing.thread.replyId };
  }

  return null;
}