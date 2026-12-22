import type { LoopCheckResult } from './loopPrevention.ts';
import { evaluateInboundLoopRisk } from './loopPrevention.ts';
import type { InboundThreadMatch } from './threadMatching.ts';
import { matchInboundThread } from './threadMatching.ts';
import type { SenderValidationResult } from './senderMatch.ts';
import { validateInboundSender } from './senderMatch.ts';
import { resolveInboundRouting, type InboundRoutingOutcome } from './unmatchedHandling.ts';
import { sanitizeInboundBody, type SanitizedInboundBody } from './htmlSanitize.ts';
import { parseInboundAttachments, type AttachmentParseResult, type RawInboundAttachment } from './attachments.ts';
import { buildSupportInboundAuditRecord, type SupportInboundAuditRecord } from './auditHooks.ts';
import { planInboundNotification, type PlannedInboundNotification } from './notificationHook.ts';
import { mapInboundTicket, type InboundTicketMapping, type ResolvedInquiryContext, type ResolvedReplyContext, type ResolvedTicketContext } from './ticketMapping.ts';

export type ResendInboundPayload = {
  type?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[] | string;
    subject?: string;
    text?: string | null;
    html?: string | null;
    headers?: Record<string, string>;
    in_reply_to?: string | null;
    references?: string | null;
    attachments?: RawInboundAttachment[];
  };
};

export type InboundSenderContext = {
  outboundRecipientEmail?: string | null;
  inquiryContactEmail?: string | null;
  providerMessageIdToReplyId?: Record<string, string>;
};

export type ProcessInboundEmailResult =
  | { ok: false; stage: 'loop'; loop: LoopCheckResult & { allow: false } }
  | {
      ok: true;
      eventId: string;
      providerEmailId: string | null;
      thread: InboundThreadMatch;
      sender: SenderValidationResult;
      routing: InboundRoutingOutcome;
      ticketMap: InboundTicketMapping;
      body: SanitizedInboundBody;
      attachments: AttachmentParseResult;
      audit: SupportInboundAuditRecord;
      notification: PlannedInboundNotification;
      fromEmail: string | null;
      subject: string | null;
    };

function normalizeToList(value: string[] | string | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export function processInboundEmailScaffold(input: {
  eventId: string;
  payload: ResendInboundPayload;
  senderContext?: InboundSenderContext;
  ownedFromDomains?: string[];
  resolved?: {
    reply?: ResolvedReplyContext | null;
    inquiry?: ResolvedInquiryContext | null;
    ticket?: ResolvedTicketContext | null;
    thread?: InboundThreadMatch;
  };
}): ProcessInboundEmailResult {
  const data = input.payload.data ?? {};
  const emailHeaders = data.headers ?? {};

  const loop = evaluateInboundLoopRisk({
    headers: emailHeaders,
    from: data.from ?? null,
    references: data.references ?? undefined,
    ownedFromDomains: input.ownedFromDomains ?? ['nexestate.co', 'resend.dev'],
  });

  if (!loop.allow) {
    return { ok: false, stage: 'loop', loop };
  }

  const thread =
    input.resolved?.thread ??
    matchInboundThread({
      toAddresses: normalizeToList(data.to),
      inReplyTo: data.in_reply_to ?? emailHeaders['in-reply-to'] ?? null,
      references: data.references ?? emailHeaders.references ?? null,
      providerMessageIdToReplyId: input.senderContext?.providerMessageIdToReplyId,
    });

  const sender = validateInboundSender({
    from: data.from,
    thread,
    outboundRecipientEmail: input.senderContext?.outboundRecipientEmail,
    inquiryContactEmail: input.senderContext?.inquiryContactEmail,
  });

  const ticketMap = mapInboundTicket({
    thread,
    reply: input.resolved?.reply,
    inquiry: input.resolved?.inquiry,
    ticket: input.resolved?.ticket,
  });

  const routing = resolveInboundRouting({
    thread,
    sender,
    ticketMap: thread.kind === 'unmatched' ? null : ticketMap,
  });

  const body = sanitizeInboundBody({ text: data.text, html: data.html });
  const attachments = parseInboundAttachments(data.attachments);

  const mapped = ticketMap.mapped ? ticketMap : { inquiryId: null, replyId: null, ticketId: null };

  const audit = buildSupportInboundAuditRecord({
    event: routing.route === 'quarantine' ? 'inbound_quarantined' : 'inbound_accepted',
    eventId: input.eventId,
    providerEmailId: data.email_id ?? null,
    thread,
    routing,
    detail: {
      type: input.payload.type ?? null,
      attachmentCount: attachments.attachments.length,
      bodyStripped: body.stripped,
      inquiryId: mapped.inquiryId,
      replyId: mapped.replyId,
      ticketId: mapped.ticketId,
    },
  });

  const notification = planInboundNotification({
    routing,
    eventId: input.eventId,
    inquiryId: mapped.inquiryId,
    replyId: mapped.replyId,
    ticketId: mapped.ticketId,
  });

  return {
    ok: true,
    eventId: input.eventId,
    providerEmailId: data.email_id ?? null,
    thread,
    sender,
    routing,
    ticketMap,
    body,
    attachments,
    audit,
    notification,
    fromEmail: data.from ?? null,
    subject: data.subject ?? null,
  };
}
