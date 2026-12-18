/**
 * Shared Svix signing + stage labels for local C2 Edge HTTP smoke (Node only).
 */
import { createHmac, randomBytes } from 'node:crypto';

export const C2_INGRESS_STAGE_ORDER = [
  'body_size',
  'verify_signature',
  'kill_switch',
  'replay_guard',
  'parse_json',
  'durable_claim',
  'process_persist',
];

/**
 * @param {string} secret
 * @param {string} svixId
 * @param {number} timestampSec
 * @param {string} rawBody
 */
export function signResendWebhookBody(secret, svixId, timestampSec, rawBody) {
  const raw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const key = Buffer.from(raw, 'base64');
  const signed = `${svixId}.${timestampSec}.${rawBody}`;
  const sig = createHmac('sha256', key).update(signed, 'utf8').digest('base64');
  return {
    'svix-id': svixId,
    'svix-timestamp': String(timestampSec),
    'svix-signature': `v1,${sig}`,
  };
}

export function sampleInboundEmailPayload() {
  return JSON.stringify({
    type: 'email.received',
    data: {
      email_id: `em_${randomBytes(4).toString('hex')}`,
      from: 'visitor@example.com',
      to: ['support@nexestate.co'],
    },
  });
}