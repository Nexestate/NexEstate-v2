import type { InboundThreadMatch } from './threadMatching.ts';
import { collectMessageIdHeaders, extractProviderMessageToken } from './threadMatching.ts';
import type {
  ResolvedInquiryContext,
  ResolvedReplyContext,
  ResolvedTicketContext,
} from './ticketMapping.ts';

export type InboundContextLookupResult =
  | {
      ok: true;
      senderContext: {
        outboundRecipientEmail?: string | null;
        inquiryContactEmail?: string | null;
        providerMessageIdToReplyId?: Record<string, string>;
      };
      reply: ResolvedReplyContext | null;
      inquiry: ResolvedInquiryContext | null;
      ticket: ResolvedTicketContext | null;
      thread: InboundThreadMatch;
    }
  | { ok: false; reason: 'lookup_unavailable' };

export type InboundContextLookup = {
  loadReply(replyId: string): Promise<ResolvedReplyContext | null>;
  loadInquiry(inquiryId: string): Promise<ResolvedInquiryContext | null>;
  loadTicket(ticketId: string): Promise<ResolvedTicketContext | null>;
  findReplyByProviderMessageId(providerMessageId: string): Promise<ResolvedReplyContext | null>;
};

export async function resolveInboundContext(input: {
  thread: InboundThreadMatch;
  inReplyTo?: string | null;
  references?: string | null;
  lookup: InboundContextLookup;
}): Promise<InboundContextLookupResult> {
  try {
    let thread = input.thread;
    const providerMessageIdToReplyId: Record<string, string> = {};

    if (thread.kind === 'unmatched') {
      for (const msgId of collectMessageIdHeaders({
        inReplyTo: input.inReplyTo,
        references: input.references,
      })) {
        const token = extractProviderMessageToken(msgId);
        if (!token) continue;
        const found = await input.lookup.findReplyByProviderMessageId(token);
        if (found) {
          providerMessageIdToReplyId[token] = found.id;
          thread = {
            kind: 'outbound_reply',
            replyId: found.id,
            via: msgId === (input.inReplyTo || '').replace(/^<|>$/g, '').toLowerCase() ? 'in_reply_to' : 'references',
          };
          break;
        }
      }
    }

    if (thread.kind === 'outbound_reply') {
      const reply = await input.lookup.loadReply(thread.replyId);
      const inquiry = reply?.inquiryId ? await input.lookup.loadInquiry(reply.inquiryId) : null;
      const ticket = reply?.ticketId ? await input.lookup.loadTicket(reply.ticketId) : null;
      return {
        ok: true,
        senderContext: {
          outboundRecipientEmail: reply?.recipientEmail ?? null,
          inquiryContactEmail: inquiry?.email ?? null,
          providerMessageIdToReplyId,
        },
        reply,
        inquiry,
        ticket,
        thread,
      };
    }

    if (thread.kind === 'public_inquiry') {
      const inquiry = await input.lookup.loadInquiry(thread.inquiryId);
      return {
        ok: true,
        senderContext: {
          inquiryContactEmail: inquiry?.email ?? null,
          providerMessageIdToReplyId,
        },
        reply: null,
        inquiry,
        ticket: null,
        thread,
      };
    }

    return {
      ok: true,
      senderContext: { providerMessageIdToReplyId },
      reply: null,
      inquiry: null,
      ticket: null,
      thread,
    };
  } catch {
    return { ok: false, reason: 'lookup_unavailable' };
  }
}
