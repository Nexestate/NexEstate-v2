import { createHmac, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  SVIX_HEADER_ID,
  SVIX_HEADER_SIGNATURE,
  SVIX_HEADER_TIMESTAMP,
  verifySvixWebhookSignature,
} from './webhookSignature';

function signSvixPayload(secret: string, svixId: string, timestampSec: number, rawBody: string): Record<string, string> {
  const raw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const key = Buffer.from(raw, 'base64');
  const signed = `${svixId}.${timestampSec}.${rawBody}`;
  const sig = createHmac('sha256', key).update(signed, 'utf8').digest('base64');
  return {
    [SVIX_HEADER_ID]: svixId,
    [SVIX_HEADER_TIMESTAMP]: String(timestampSec),
    [SVIX_HEADER_SIGNATURE]: `v1,${sig}`,
  };
}

const TEST_SECRET = `whsec_${randomBytes(24).toString('base64')}`;

describe('verifySvixWebhookSignature', () => {
  it('accepts a valid signature (fail-open only after verify)', async () => {
    const body = JSON.stringify({ type: 'email.received', data: { email_id: 'em_1' } });
    const now = 1_700_000_000;
    const headers = signSvixPayload(TEST_SECRET, 'evt_valid', now, body);
    const result = await verifySvixWebhookSignature({
      rawBody: body,
      headers,
      signingSecret: TEST_SECRET,
      nowSec: now,
    });
    expect(result).toEqual({ ok: true, eventId: 'evt_valid', timestampSec: now });
  });

  it('rejects missing signature headers', async () => {
    const result = await verifySvixWebhookSignature({
      rawBody: '{}',
      headers: {},
      signingSecret: TEST_SECRET,
      nowSec: 1_700_000_000,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('missing_headers');
  });

  it('rejects tampered body', async () => {
    const body = '{"type":"email.received"}';
    const now = 1_700_000_000;
    const headers = signSvixPayload(TEST_SECRET, 'evt_tamper', now, body);
    const result = await verifySvixWebhookSignature({
      rawBody: body + ' ',
      headers,
      signingSecret: TEST_SECRET,
      nowSec: now,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('invalid_signature');
  });

  it('rejects timestamp skew', async () => {
    const body = '{}';
    const signedAt = 1_700_000_000;
    const headers = signSvixPayload(TEST_SECRET, 'evt_skew', signedAt, body);
    const result = await verifySvixWebhookSignature({
      rawBody: body,
      headers,
      signingSecret: TEST_SECRET,
      nowSec: signedAt + 600,
      toleranceSec: 300,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('timestamp_skew');
  });
});