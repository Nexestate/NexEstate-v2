import { describe, expect, it } from 'vitest';
import { normalizeEmailAddress, validateInboundSender } from './senderMatch';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';

describe('senderMatch', () => {
  it('normalizes display-name From headers', () => {
    expect(normalizeEmailAddress('Visitor <visitor@example.com>')).toBe('visitor@example.com');
  });

  it('rejects sender mismatch on outbound reply when context provided', () => {
    const result = validateInboundSender({
      from: 'attacker@evil.test',
      thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
      outboundRecipientEmail: 'visitor@example.com',
    });
    expect(result).toEqual({ ok: false, reason: 'sender_mismatch' });
  });

  it('flags missing from address', () => {
    expect(
      validateInboundSender({
        from: '',
        thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
        outboundRecipientEmail: 'visitor@example.com',
      }),
    ).toEqual({ ok: false, reason: 'missing_from' });
  });

  it('fail-closes when outbound context is missing', () => {
    expect(
      validateInboundSender({
        from: 'visitor@example.com',
        thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
      }),
    ).toEqual({ ok: false, reason: 'sender_context_missing' });
  });

  it('accepts inquiry sender when email matches', () => {
    const result = validateInboundSender({
      from: 'visitor@example.com',
      thread: { kind: 'public_inquiry', inquiryId: INQUIRY_ID, via: 'plus_tag' },
      inquiryContactEmail: 'VISITOR@example.com',
    });
    expect(result).toEqual({ ok: true });
  });
});
