import { describe, expect, it } from 'vitest';
import { runSupportInboundIngress } from './ingressPipeline';
import {
  createMemoryDurableBacking,
  createMemoryDurableInboundStore,
} from './durableStore';
import { decodeSvixSigningSecret, SVIX_HEADER_ID, SVIX_HEADER_SIGNATURE, SVIX_HEADER_TIMESTAMP } from './webhookSignature';
import type { InboundContextLookup } from './contextLookup';
import { SUPPORT_INBOUND_MAX_BODY_BYTES } from './httpLimits';
import { serializeAuditRecordForQueue, buildSupportInboundAuditRecord } from './auditHooks';

async function hmacSha256Base64(secret: Uint8Array, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(sig);
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function testSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return `whsec_${btoa(bin)}`;
}

async function sign(secret: string, svixId: string, ts: number, rawBody: string) {
  const secretBytes = decodeSvixSigningSecret(secret)!;
  const signed = `${svixId}.${ts}.${rawBody}`;
  const sig = await hmacSha256Base64(secretBytes, signed);
  return {
    [SVIX_HEADER_ID]: svixId,
    [SVIX_HEADER_TIMESTAMP]: String(ts),
    [SVIX_HEADER_SIGNATURE]: `v1,${sig}`,
  };
}

const REPLY_ID = 'd1221e3d-0678-4731-b5f7-0312a6cca4b9';
const INQUIRY_ID = '00000000-0000-4000-8000-000000000001';

function lookupForReply(): InboundContextLookup {
  return {
    async loadReply(id) {
      if (id !== REPLY_ID) return null;
      return {
        id: REPLY_ID,
        recipientEmail: 'visitor@example.com',
        inquiryId: INQUIRY_ID,
        ticketId: null,
      };
    },
    async loadInquiry(id) {
      if (id !== INQUIRY_ID) return null;
      return { id: INQUIRY_ID, email: 'visitor@example.com' };
    },
    async loadTicket() {
      return null;
    },
    async findReplyByProviderMessageId() {
      return null;
    },
  };
}

function matchedPayload(from: string) {
  return JSON.stringify({
    type: 'email.received',
    data: {
      email_id: 'em_1',
      from,
      to: [`support+reply.${REPLY_ID}@nexestate.co`],
      subject: 'secret subject',
      text: 'secret body',
    },
  });
}

describe('C2 inbound security regressions', () => {
  const secret = testSecret();
  const now = 1_700_000_000;
  const ingestOpen = {
    ingestDisabledEnv: 'false' as const,
    ingestDb: { value: 'false', error: false, rowMissing: false },
  };

  it('rejects bad signatures', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const headers = await sign(secret, 'evt_bad_sig', now, rawBody);
    headers[SVIX_HEADER_SIGNATURE] = 'v1,not-a-valid-signature';
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(createMemoryDurableBacking()),
      nowSec: now,
    });
    expect(result.httpStatus).toBe(401);
    expect(result.body.outcome).toBe('webhook_signature_invalid');
    expect(JSON.stringify(result.body)).not.toMatch(/secret body|visitor@example.com/);
  });

  it('returns 503 when signing secret is missing', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const headers = await sign(secret, 'evt_missing_secret', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: '',
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(createMemoryDurableBacking()),
      nowSec: now,
    });
    expect(result.httpStatus).toBe(503);
    expect(result.notification).toMatchObject({ kind: 'support_inbound_signature_failure', reason: 'missing_secret' });
  });

  it('rejects oversized bodies before signature processing', async () => {
    const rawBody = 'x'.repeat(SUPPORT_INBOUND_MAX_BODY_BYTES + 1);
    const result = await runSupportInboundIngress({
      rawBody,
      headers: {},
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(createMemoryDurableBacking()),
    });
    expect(result.stage).toBe('body_size');
    expect(result.httpStatus).toBe(413);
    expect(result.body.outcome).toBe('payload_too_large');
  });

  it('quarantines sender mismatch and omits PII from the webhook response', async () => {
    const rawBody = matchedPayload('evil@example.com');
    const headers = await sign(secret, 'evt_mismatch', now, rawBody);
    const backing = createMemoryDurableBacking();
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(backing),
      contextLookup: lookupForReply(),
      nowSec: now,
    });
    expect(result.body).toEqual({ ok: true, outcome: 'quarantined', eventId: 'evt_mismatch' });
    const stored = backing.rows.get('resend::evt_mismatch');
    expect(stored?.quarantine_reason).toBe('sender_mismatch');
    expect(result.notification).toMatchObject({ kind: 'support_inbound_quarantine', reason: 'sender_mismatch' });
  });

  it('fail-closes when durable table is missing instead of using memory', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const headers = await sign(secret, 'evt_missing_table', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(createMemoryDurableBacking({ available: false })),
      contextLookup: lookupForReply(),
      nowSec: now,
    });
    expect(result.httpStatus).toBe(503);
    expect(result.body.outcome).toBe('replay_store_unavailable');
  });

  it('does not claim success when persist complete fails', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const headers = await sign(secret, 'evt_persist_fail', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: {
        async claim() {
          return { ok: true, status: 'claimed' };
        },
        async complete() {
          return { ok: false };
        },
      },
      contextLookup: lookupForReply(),
      nowSec: now,
    });
    expect(result.httpStatus).toBe(503);
    expect(result.body).toEqual({ ok: false, outcome: 'persist_failed', eventId: 'evt_persist_fail' });
  });

  it('treats concurrent duplicate svix-id as a single claim', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const backing = createMemoryDurableBacking();
    const store = createMemoryDurableInboundStore(backing);
    const headers = await sign(secret, 'evt_concurrent', now, rawBody);
    const run = () =>
      runSupportInboundIngress({
        rawBody,
        headers,
        signingSecret: secret,
        ...ingestOpen,
        durableStore: store,
        contextLookup: lookupForReply(),
        nowSec: now,
      });
    const [a, b] = await Promise.all([run(), run()]);
    const outcomes = [a.body.outcome, b.body.outcome].sort();
    expect(outcomes).toEqual(['accepted', 'duplicate_event']);
    expect(backing.rows.size).toBe(1);
  });

  it('keeps replay protection after a simulated process restart', async () => {
    const rawBody = matchedPayload('visitor@example.com');
    const backing = createMemoryDurableBacking();
    const headers = await sign(secret, 'evt_restart', now, rawBody);
    const first = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(backing),
      contextLookup: lookupForReply(),
      nowSec: now,
    });
    expect(first.body.outcome).toBe('accepted');

    const afterRestart = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ...ingestOpen,
      durableStore: createMemoryDurableInboundStore(backing),
      contextLookup: lookupForReply(),
      nowSec: now,
    });
    expect(afterRestart.body).toEqual({ ok: true, outcome: 'duplicate_event', eventId: 'evt_restart' });
  });

  it('redacts subject/body/email from audit logs', () => {
    const json = serializeAuditRecordForQueue(
      buildSupportInboundAuditRecord({
        event: 'inbound_accepted',
        eventId: 'evt_log',
        detail: { subject: 'hello', body: 'secret', from: 'visitor@example.com' },
      }),
    );
    expect(json).not.toMatch(/secret|visitor@example.com|hello/);
    expect(json).toMatch(/redacted/);
  });
});
