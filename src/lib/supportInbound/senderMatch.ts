import type { InboundThreadMatch } from './threadMatching.ts';
import { parseEmailAddress } from './threadMatching.ts';

export type SenderValidationResult =
  | { ok: true }
  | { ok: false; reason: 'missing_from' | 'sender_mismatch' | 'sender_context_missing' }
  | { ok: 'skipped'; reason: 'unmatched_thread' };

export function normalizeEmailAddress(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const angle = trimmed.match(/<([^>]+)>/);
  const addr = angle ? angle[1] : trimmed;
  const parsed = parseEmailAddress(addr);
  if (!parsed) return null;
  return `${parsed.local}@${parsed.domain}`;
}

export function validateInboundSender(input: {
  from: string | null | undefined;
  thread: InboundThreadMatch;
  outboundRecipientEmail?: string | null;
  inquiryContactEmail?: string | null;
}): SenderValidationResult {
  const fromNorm = normalizeEmailAddress(input.from);
  if (!fromNorm) return { ok: false, reason: 'missing_from' };

  if (input.thread.kind === 'unmatched') {
    return { ok: 'skipped', reason: 'unmatched_thread' };
  }

  if (input.thread.kind === 'outbound_reply') {
    const expected = normalizeEmailAddress(input.outboundRecipientEmail);
    if (!expected) return { ok: false, reason: 'sender_context_missing' };
    if (fromNorm !== expected) return { ok: false, reason: 'sender_mismatch' };
    return { ok: true };
  }

  const expectedInquiry = normalizeEmailAddress(input.inquiryContactEmail);
  if (!expectedInquiry) return { ok: false, reason: 'sender_context_missing' };
  if (fromNorm !== expectedInquiry) return { ok: false, reason: 'sender_mismatch' };
  return { ok: true };
}
