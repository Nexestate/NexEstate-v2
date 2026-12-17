import { describe, expect, it } from 'vitest';
import { matchInboundThread, matchReplyIdFromPlusTag, normalizeMessageId } from './threadMatching';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';

describe('threadMatching', () => {
  it('matches support+reply.<uuid> plus-tag addressing', () => {
    const tag = matchReplyIdFromPlusTag(`reply.${REPLY_ID}`);
    expect(tag).toBe(REPLY_ID);
    const match = matchInboundThread({
      toAddresses: [`support+reply.${REPLY_ID}@nexestate.co`],
    });
    expect(match).toEqual({ kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' });
  });

  it('matches inquiry plus-tag without Sprint A claim keys', () => {
    const match = matchInboundThread({
      toAddresses: [`support+inquiry.${INQUIRY_ID}@nexestate.co`],
    });
    expect(match).toEqual({ kind: 'public_inquiry', inquiryId: INQUIRY_ID, via: 'plus_tag' });
  });

  it('matches In-Reply-To via provider_message_id lookup', () => {
    const providerId = 're_abc123token';
    const match = matchInboundThread({
      inReplyTo: `<${providerId}@resend.dev>`,
      providerMessageIdToReplyId: { [providerId]: REPLY_ID },
    });
    expect(match).toEqual({ kind: 'outbound_reply', replyId: REPLY_ID, via: 'in_reply_to' });
  });

  it('normalizes angle-bracket Message-IDs', () => {
    expect(normalizeMessageId('<Foo@Bar>')).toBe('foo@bar');
  });
});