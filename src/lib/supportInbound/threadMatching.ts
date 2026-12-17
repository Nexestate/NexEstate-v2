/**
 * Thread association for C2 inbound — does not touch Sprint A nexestate-inq-* claim keys.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Local-part tag: support+reply.<reply_uuid>@domain */
export const REPLY_PLUS_TAG_PREFIX = 'reply.';

export type InboundThreadMatch =
  | { kind: 'outbound_reply'; replyId: string; via: 'plus_tag' | 'in_reply_to' | 'references' }
  | { kind: 'public_inquiry'; inquiryId: string; via: 'plus_tag' }
  | { kind: 'unmatched' };

export function normalizeMessageId(value: string): string {
  return value.trim().replace(/^<|>$/g, '').toLowerCase();
}

export function parseEmailAddress(raw: string): { local: string; domain: string } | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/<?([^@\s<>]+)@([^@\s<>]+)>?$/i);
  if (!match) return null;
  return { local: match[1].toLowerCase(), domain: match[2].toLowerCase() };
}

/** Extract tag after first '+' in local part (e.g. support+reply.<uuid>). */
export function extractPlusTag(localPart: string): string | null {
  const plus = localPart.indexOf('+');
  if (plus < 0) return null;
  return localPart.slice(plus + 1).trim() || null;
}

export function matchReplyIdFromPlusTag(tag: string): string | null {
  const normalized = tag.toLowerCase();
  if (!normalized.startsWith(REPLY_PLUS_TAG_PREFIX)) return null;
  const id = normalized.slice(REPLY_PLUS_TAG_PREFIX.length);
  return UUID_RE.test(id) ? id : null;
}

export function matchInquiryIdFromPlusTag(tag: string): string | null {
  const normalized = tag.toLowerCase();
  if (!normalized.startsWith('inquiry.')) return null;
  const id = normalized.slice('inquiry.'.length);
  return UUID_RE.test(id) ? id : null;
}

/** Resend / provider ids stored on support_outbound_replies.provider_message_id */
export function extractProviderMessageToken(messageId: string): string | null {
  const norm = normalizeMessageId(messageId);
  if (!norm) return null;
  const at = norm.indexOf('@');
  const token = at >= 0 ? norm.slice(0, at) : norm;
  return token.length >= 8 ? token : null;
}

export function collectMessageIdHeaders(input: {
  inReplyTo?: string | null;
  references?: string | null | string[];
}): string[] {
  const out: string[] = [];
  if (input.inReplyTo) out.push(normalizeMessageId(input.inReplyTo));
  const refs = input.references;
  if (typeof refs === 'string') {
    for (const part of refs.split(/\s+/)) {
      const n = normalizeMessageId(part);
      if (n) out.push(n);
    }
  } else if (Array.isArray(refs)) {
    for (const ref of refs) {
      const n = normalizeMessageId(ref);
      if (n) out.push(n);
    }
  }
  return [...new Set(out)];
}

export function matchInboundThread(input: {
  toAddresses?: string[];
  inReplyTo?: string | null;
  references?: string | null | string[];
  providerMessageIdToReplyId?: Record<string, string>;
}): InboundThreadMatch {
  for (const rawTo of input.toAddresses ?? []) {
    const parsed = parseEmailAddress(rawTo);
    if (!parsed) continue;
    const tag = extractPlusTag(parsed.local);
    if (!tag) continue;
    const replyId = matchReplyIdFromPlusTag(tag);
    if (replyId) return { kind: 'outbound_reply', replyId, via: 'plus_tag' };
    const inquiryId = matchInquiryIdFromPlusTag(tag);
    if (inquiryId) return { kind: 'public_inquiry', inquiryId, via: 'plus_tag' };
  }

  const inReplyNorm = input.inReplyTo ? normalizeMessageId(input.inReplyTo) : null;
  const lookup = input.providerMessageIdToReplyId ?? {};

  for (const msgId of collectMessageIdHeaders(input)) {
    const via = msgId === inReplyNorm ? 'in_reply_to' : 'references';

    const token = extractProviderMessageToken(msgId);
    if (token) {
      const replyId = lookup[token] ?? lookup[normalizeMessageId(token)];
      if (replyId && UUID_RE.test(replyId)) {
        return { kind: 'outbound_reply', replyId, via };
      }
    }

    const nexReply = msgId.match(/nexestate-reply-([0-9a-f-]{36})/i);
    if (nexReply && UUID_RE.test(nexReply[1])) {
      return { kind: 'outbound_reply', replyId: nexReply[1], via };
    }
  }

  return { kind: 'unmatched' };
}