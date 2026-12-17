/**
 * Resend webhooks use Svix signing (whsec_* secret).
 * Fail-closed: missing/invalid signature → reject before parsing business payload.
 */

export const SVIX_HEADER_ID = 'svix-id';
export const SVIX_HEADER_TIMESTAMP = 'svix-timestamp';
export const SVIX_HEADER_SIGNATURE = 'svix-signature';

const DEFAULT_TOLERANCE_SEC = 300;

export type WebhookVerifyResult =
  | { ok: true; eventId: string; timestampSec: number }
  | { ok: false; reason: 'missing_secret' | 'missing_headers' | 'invalid_timestamp' | 'timestamp_skew' | 'invalid_signature' };

export function decodeSvixSigningSecret(secret: string): Uint8Array | null {
  const trimmed = secret.trim();
  if (!trimmed) return null;
  const raw = trimmed.startsWith('whsec_') ? trimmed.slice('whsec_'.length) : trimmed;
  try {
    const bin = atob(raw);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function headerLookup(headers: Headers | Record<string, string>, name: string): string | null {
  if (headers instanceof Headers) {
    return headers.get(name) ?? headers.get(name.toLowerCase());
  }
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return null;
}

function parseTimestampSec(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function hmacSha256Base64(secret: Uint8Array, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(sig);
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function parseSignatureCandidates(header: string | null): string[] {
  if (!header) return [];
  return header
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part.startsWith('v1,') ? part.slice(3) : part));
}

export async function verifySvixWebhookSignature(input: {
  rawBody: string;
  headers: Headers | Record<string, string>;
  signingSecret: string | null | undefined;
  nowSec?: number;
  toleranceSec?: number;
}): Promise<WebhookVerifyResult> {
  const secretBytes = input.signingSecret ? decodeSvixSigningSecret(input.signingSecret) : null;
  if (!secretBytes) return { ok: false, reason: 'missing_secret' };

  const svixId = headerLookup(input.headers, SVIX_HEADER_ID);
  const svixTimestamp = headerLookup(input.headers, SVIX_HEADER_TIMESTAMP);
  const svixSignature = headerLookup(input.headers, SVIX_HEADER_SIGNATURE);
  if (!svixId || !svixTimestamp || !svixSignature) {
    return { ok: false, reason: 'missing_headers' };
  }

  const timestampSec = parseTimestampSec(svixTimestamp);
  if (timestampSec === null) return { ok: false, reason: 'invalid_timestamp' };

  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSec ?? DEFAULT_TOLERANCE_SEC;
  if (Math.abs(nowSec - timestampSec) > tolerance) {
    return { ok: false, reason: 'timestamp_skew' };
  }

  const signedPayload = `${svixId}.${svixTimestamp}.${input.rawBody}`;
  const expected = await hmacSha256Base64(secretBytes, signedPayload);
  const candidates = parseSignatureCandidates(svixSignature);
  const valid = candidates.some((candidate) => timingSafeEqual(candidate, expected));
  if (!valid) return { ok: false, reason: 'invalid_signature' };

  return { ok: true, eventId: svixId, timestampSec };
}