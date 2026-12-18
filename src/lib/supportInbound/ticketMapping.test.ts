import { describe, expect, it } from 'vitest';
import { mapInboundTicket } from './ticketMapping';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';
const TICKET_ID = '00000000-0000-4000-8000-000000000099';

describe('mapInboundTicket', () => {
  it('maps registered reply onto existing ticket', () => {
    expect(
      mapInboundTicket({
        thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
        reply: { id: REPLY_ID, recipientEmail: 'user@example.com', inquiryId: null, ticketId: TICKET_ID },
        ticket: { id: TICKET_ID },
      }),
    ).toEqual({ mapped: true, inquiryId: null, replyId: REPLY_ID, ticketId: TICKET_ID });
  });

  it('maps public inquiry onto existing inquiry thread', () => {
    expect(
      mapInboundTicket({
        thread: { kind: 'public_inquiry', inquiryId: INQUIRY_ID, via: 'plus_tag' },
        inquiry: { id: INQUIRY_ID, email: 'user@example.com' },
      }),
    ).toEqual({ mapped: true, inquiryId: INQUIRY_ID, replyId: null, ticketId: null });
  });

  it('quarantines when referenced ticket/inquiry is missing', () => {
    expect(
      mapInboundTicket({
        thread: { kind: 'outbound_reply', replyId: REPLY_ID, via: 'plus_tag' },
        reply: { id: REPLY_ID, recipientEmail: 'user@example.com', inquiryId: null, ticketId: TICKET_ID },
        ticket: null,
      }),
    ).toEqual({ mapped: false, reason: 'ticket_unmapped' });
  });
});
