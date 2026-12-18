import { describe, expect, it } from 'vitest';
import { processInboundEmailScaffold } from './processInboundEmail';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';

describe('processInboundEmailScaffold', () => {
  it('quarantines unmatched inbound', () => {
    const result = processInboundEmailScaffold({
      eventId: 'evt_1',
      payload: {
        type: 'email.received',
        data: { from: 'visitor@example.com', to: ['support@nexestate.co'] },
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing).toEqual({ route: 'quarantine', reason: 'unmatched_thread' });
  });

  it('drops mailer-daemon before routing', () => {
    const result = processInboundEmailScaffold({
      eventId: 'evt_loop',
      payload: {
        type: 'email.received',
        data: {
          from: 'Mailer-Daemon@nexestate.co',
          to: [`support+reply.${REPLY_ID}@nexestate.co`],
        },
      },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.loop.reason).toBe('mailer_daemon_from');
  });

  it('quarantines sender mismatch when thread matched', () => {
    const result = processInboundEmailScaffold({
      eventId: 'evt_mismatch',
      payload: {
        type: 'email.received',
        data: {
          from: 'evil@example.com',
          to: [`support+reply.${REPLY_ID}@nexestate.co`],
        },
      },
      senderContext: { outboundRecipientEmail: 'visitor@example.com' },
      resolved: {
        reply: {
          id: REPLY_ID,
          recipientEmail: 'visitor@example.com',
          inquiryId: INQUIRY_ID,
          ticketId: null,
        },
        inquiry: { id: INQUIRY_ID, email: 'visitor@example.com' },
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing).toEqual({ route: 'quarantine', reason: 'sender_mismatch' });
  });

  it('quarantines matched thread when sender context is missing', () => {
    const result = processInboundEmailScaffold({
      eventId: 'evt_nocontext',
      payload: {
        type: 'email.received',
        data: {
          from: 'visitor@example.com',
          to: [`support+reply.${REPLY_ID}@nexestate.co`],
        },
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing).toEqual({ route: 'quarantine', reason: 'sender_context_missing' });
  });

  it('accepts matched reply thread with sender context and inquiry mapping', () => {
    const result = processInboundEmailScaffold({
      eventId: 'evt_2',
      payload: {
        type: 'email.received',
        data: {
          from: 'visitor@example.com',
          to: [`support+reply.${REPLY_ID}@nexestate.co`],
          html: '<p>thanks</p>',
        },
      },
      senderContext: { outboundRecipientEmail: 'visitor@example.com' },
      resolved: {
        reply: {
          id: REPLY_ID,
          recipientEmail: 'visitor@example.com',
          inquiryId: INQUIRY_ID,
          ticketId: null,
        },
        inquiry: { id: INQUIRY_ID, email: 'visitor@example.com' },
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing.route).toBe('matched');
    expect(result.notification?.kind).toBe('support_inbound_reply');
    expect(result.ticketMap).toMatchObject({ mapped: true, inquiryId: INQUIRY_ID, replyId: REPLY_ID });
  });
});
