import { describe, expect, it } from 'vitest';
import { processInboundEmailScaffold } from './processInboundEmail';

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';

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
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing).toEqual({ route: 'quarantine', reason: 'sender_mismatch' });
  });

  it('accepts matched reply thread with sender context', () => {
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
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.routing.route).toBe('matched');
    expect(result.notification).toBeNull();
  });
});