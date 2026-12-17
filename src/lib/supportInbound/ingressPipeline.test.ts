import { describe, expect, it } from 'vitest';
import {
  SUPPORT_INBOUND_EDGE_STAGE_ORDER,
  runSupportInboundIngress,
} from './ingressPipeline';
import { createBoundedReplayStore } from './replayProtection';
import { decodeSvixSigningSecret, SVIX_HEADER_ID, SVIX_HEADER_SIGNATURE, SVIX_HEADER_TIMESTAMP } from './webhookSignature';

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

describe('SUPPORT_INBOUND_EDGE_STAGE_ORDER', () => {
  it('documents signature before kill-switch and JSON parse', () => {
    expect(SUPPORT_INBOUND_EDGE_STAGE_ORDER.indexOf('verify_signature')).toBeLessThan(
      SUPPORT_INBOUND_EDGE_STAGE_ORDER.indexOf('kill_switch'),
    );
    expect(SUPPORT_INBOUND_EDGE_STAGE_ORDER.indexOf('kill_switch')).toBeLessThan(
      SUPPORT_INBOUND_EDGE_STAGE_ORDER.indexOf('parse_json'),
    );
  });
});

describe('runSupportInboundIngress', () => {
  const secret = testSecret();
  const now = 1_700_000_000;
  const store = createBoundedReplayStore(50);

  it('rejects unsigned body before kill-switch or JSON parse', async () => {
    const result = await runSupportInboundIngress({
      rawBody: 'not-json{{{',
      headers: {},
      signingSecret: secret,
      ingestDisabledEnv: 'true',
      replayStore: store,
    });
    expect(result.stage).toBe('verify_signature');
    if (result.stage === 'verify_signature') expect(result.httpStatus).toBe(401);
  });

  it('blocks ingest by kill-switch after valid signature without parsing invalid JSON', async () => {
    const rawBody = '{{{invalid json but signed}}}';
    const headers = await sign(secret, 'evt_ks', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ingestDisabledEnv: 'true',
      replayStore: store,
      nowSec: now,
    });
    expect(result.stage).toBe('kill_switch');
    if (result.stage === 'kill_switch') {
      expect(result.body.outcome).toBe('ingest_disabled_kill_switch');
    }
  });

  it('defaults kill-switch blocked when env unset (fail-closed)', async () => {
    const rawBody = JSON.stringify({ type: 'email.received', data: { from: 'a@b.co', to: ['support@nexestate.co'] } });
    const headers = await sign(secret, 'evt_default_ks', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ingestDisabledEnv: null,
      replayStore: store,
      nowSec: now,
    });
    expect(result.stage).toBe('kill_switch');
  });

  it('returns 400 for invalid JSON only when ingest enabled', async () => {
    const rawBody = '{bad-json';
    const headers = await sign(secret, 'evt_bad_json', now, rawBody);
    const result = await runSupportInboundIngress({
      rawBody,
      headers,
      signingSecret: secret,
      ingestDisabledEnv: 'false',
      replayStore: store,
      nowSec: now,
    });
    expect(result).toEqual({ stage: 'parse_json', httpStatus: 400, body: { error: 'invalid_json' } });
  });
});