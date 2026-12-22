import type { InboundThreadMatch } from './threadMatching.ts';

export type InboundTicketMapping =
  | {
      mapped: true;
      inquiryId: string | null;
      replyId: string | null;
      ticketId: string | null;
    }
  | { mapped: false; reason: 'ticket_unmapped' };

export type ResolvedReplyContext = {
  id: string;
  recipientEmail: string | null;
  inquiryId: string | null;
  ticketId: string | null;
};

export type ResolvedInquiryContext = {
  id: string;
  email: string | null;
};

export type ResolvedTicketContext = {
  id: string;
};

/**
 * Map a matched inbound thread onto an existing inquiry and/or ticket.
 * Public inquiries persist against the inquiry row.
 * Registered outbound replies persist against the existing ticket.
 * If the referenced record is missing, quarantine (do not invent tickets).
 */
export function mapInboundTicket(input: {
  thread: InboundThreadMatch;
  reply?: ResolvedReplyContext | null;
  inquiry?: ResolvedInquiryContext | null;
  ticket?: ResolvedTicketContext | null;
}): InboundTicketMapping {
  if (input.thread.kind === 'unmatched') {
    return { mapped: false, reason: 'ticket_unmapped' };
  }

  if (input.thread.kind === 'outbound_reply') {
    const reply = input.reply;
    if (!reply || reply.id !== input.thread.replyId) {
      return { mapped: false, reason: 'ticket_unmapped' };
    }
    if (reply.ticketId) {
      if (!input.ticket || input.ticket.id !== reply.ticketId) {
        return { mapped: false, reason: 'ticket_unmapped' };
      }
      return {
        mapped: true,
        inquiryId: reply.inquiryId,
        replyId: reply.id,
        ticketId: reply.ticketId,
      };
    }
    if (reply.inquiryId) {
      if (!input.inquiry || input.inquiry.id !== reply.inquiryId) {
        return { mapped: false, reason: 'ticket_unmapped' };
      }
      return {
        mapped: true,
        inquiryId: reply.inquiryId,
        replyId: reply.id,
        ticketId: null,
      };
    }
    return { mapped: false, reason: 'ticket_unmapped' };
  }

  const inquiry = input.inquiry;
  if (!inquiry || inquiry.id !== input.thread.inquiryId) {
    return { mapped: false, reason: 'ticket_unmapped' };
  }
  return {
    mapped: true,
    inquiryId: inquiry.id,
    replyId: null,
    ticketId: input.ticket?.id ?? null,
  };
}
