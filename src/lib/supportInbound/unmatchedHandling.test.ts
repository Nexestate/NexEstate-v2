import { describe, expect, it } from 'vitest';
import { resolveInboundRouting } from './unmatchedHandling';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';

describe('resolveInboundRouting', () => {
  it('quarantines unmatched thread even when sender validates', () => {
    expect(
      resolveInboundRouting({
        thread: { kind: 'unmatched', via: 'none' },
        sender: { ok: 'skipped', reason: 'unmatched_thread' },
      }),
    ).toEqual({ route: 'quarantine', reason: 'unmatched_thread' });
  });

  it('quarantines sender mismatch on matched thread', () => {
    expect(
      resolveInboundRouting({
        thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
        sender: { ok: false, reason: 'sender_mismatch' },
      }),
    ).toEqual({ route: 'quarantine', reason: 'sender_mismatch' });
  });

  it('quarantines missing from as sender_missing', () => {
    expect(
      resolveInboundRouting({
        thread: { kind: 'public_inquiry', inquiryId: INQUIRY_ID, via: 'plus_tag' },
        sender: { ok: false, reason: 'missing_from' },
      }),
    ).toEqual({ route: 'quarantine', reason: 'sender_missing' });
  });

  it('routes matched outbound reply when sender ok', () => {
    const thread = { kind: 'outbound_reply' as const, replyId: REPLY_ID, via: 'in_reply_to' as const };
    expect(
      resolveInboundRouting({
        thread,
        sender: { ok: true },
      }),
    ).toEqual({ route: 'matched', thread });
  });
});