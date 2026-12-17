import { describe, expect, it } from 'vitest';
import {
  SVIX_HEADER_ID,
  SVIX_HEADER_SIGNATURE,
  SVIX_HEADER_TIMESTAMP,
  decodeSvixSigningSecret,
  verifySvixWebhookSignature,
} from './webhookSignature';

async function hmacSha256Base64(secret: Uint8Array, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(sig);
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function randomTestSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return `whsec_${btoa(bin)}`;
}

async function signSvixPayload(
  secret: string,
  svixId: string,
  timestampSec: number,
  rawBody: string,
): Promise<Record<string, string>> {
  const secretBytes = decodeSvixSigningSecret(secret);
  if (!secretBytes) throw new Error('bad test secret');
  const signed = `${svixId}.${timestampSec}.${rawBody}`;
  const sig = await hmacSha256Base64(secretBytes, signed);
  return {
    [SVIX_HEADER_ID]: svixId,
    [SVIX_HEADER_TIMESTAMP]: String(timestampSec),
    [SVIX_HEADER_SIGNATURE]: `v1,${sig}`,
  };
}

const TEST_SECRET = randomTestSecret();

describe('verifySvixWebhookSignature', () => {
  it('accepts a valid signature', async () => {
    const body = JSON.stringify({ type: 'email.received', data: { email_id: 'em_1' } });
    const now = 1_700_000_000;
    const headers = await signSvixPayload(TEST_SECRET, 'evt_valid', now, body);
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
    const headers = await signSvixPayload(TEST_SECRET, 'evt_tamper', now, body);
    const result = await verifySvixWebhookSignature({
      rawBody: `${body} `,
      headers,
      signingSecret: TEST_SECRET,
      nowSec: now,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('invalid_signature');
  });

  it('rejects missing signing secret (fail-closed)', async () => {
    const result = await verifySvixWebhookSignature({
      rawBody: '{}',
      headers: { [SVIX_HEADER_ID]: 'x', [SVIX_HEADER_TIMESTAMP]: '1', [SVIX_HEADER_SIGNATURE]: 'v1,abc' },
      signingSecret: null,
      nowSec: 1_700_000_000,
    });
    expect(result).toEqual({ ok: false, reason: 'missing_secret' });
  });

  it('rejects wrong signing secret', async () => {
    const body = '{}';
    const now = 1_700_000_000;
    const headers = await signSvixPayload(TEST_SECRET, 'evt_wrong_sec', now, body);
    const other = randomTestSecret();
    const result = await verifySvixWebhookSignature({
      rawBody: body,
      headers,
      signingSecret: other,
      nowSec: now,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('invalid_signature');
  });

  it('rejects invalid timestamp header', async () => {
    const body = '{}';
    const headers = await signSvixPayload(TEST_SECRET, 'evt_bad_ts', 1_700_000_000, body);
    headers[SVIX_HEADER_TIMESTAMP] = 'not-a-number';
    const result = await verifySvixWebhookSignature({
      rawBody: body,
      headers,
      signingSecret: TEST_SECRET,
      nowSec: 1_700_000_000,
    });
    expect(result).toEqual({ ok: false, reason: 'invalid_timestamp' });
  });

  it('rejects timestamp skew', async () => {
    const body = '{}';
    const signedAt = 1_700_000_000;
    const headers = await signSvixPayload(TEST_SECRET, 'evt_skew', signedAt, body);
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