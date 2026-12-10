/**
 * Server-side credential envelope (AES-256-GCM). Key: INTEGRATION_CREDENTIALS_KEY (base64, 32 bytes).
 */

const ALGO = 'AES-GCM';
const IV_LEN = 12;

export type CredentialEnvironment = 'sandbox' | 'production';

export type CredentialEnvelope = {
  v: 1;
  env: CredentialEnvironment;
  iv: string;
  ciphertext: string;
};

function keyBytes(): Uint8Array | null {
  const raw = Deno.env.get('INTEGRATION_CREDENTIALS_KEY')?.trim();
  if (!raw) return null;
  try {
    const bin = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    if (bin.length !== 32) return null;
    return bin;
  } catch {
    return null;
  }
}

export function encryptionConfigured(): boolean {
  return keyBytes() !== null;
}

export async function encryptCredentials(
  plaintext: Record<string, unknown>,
  env: CredentialEnvironment,
): Promise<CredentialEnvelope> {
  const key = keyBytes();
  if (!key) throw new Error('INTEGRATION_CREDENTIALS_KEY not configured');

  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: ALGO }, false, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(plaintext));
  const cipher = await crypto.subtle.encrypt({ name: ALGO, iv }, cryptoKey, encoded);

  return {
    v: 1,
    env,
    iv: btoa(String.fromCharCode(...iv)),
    ciphertext: btoa(String.fromCharCode(...new Uint8Array(cipher))),
  };
}

export async function decryptCredentials(
  envelope: CredentialEnvelope,
): Promise<Record<string, unknown>> {
  const key = keyBytes();
  if (!key) throw new Error('INTEGRATION_CREDENTIALS_KEY not configured');
  if (envelope.v !== 1) throw new Error('Unsupported credential envelope version');

  const iv = Uint8Array.from(atob(envelope.iv), (c) => c.charCodeAt(0));
  const data = Uint8Array.from(atob(envelope.ciphertext), (c) => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: ALGO }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: ALGO, iv }, cryptoKey, data);
  return JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
}

export function isEncryptedEnvelope(value: unknown): value is CredentialEnvelope {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return o.v === 1 && typeof o.ciphertext === 'string' && typeof o.iv === 'string';
}

/** Reject storing raw secrets in JSONB (legacy mistake). */
export function looksLikePlaintextCredentials(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  if (isEncryptedEnvelope(value)) return false;
  const keys = ['client_secret', 'api_key', 'secret', 'password', 'token'];
  return keys.some((k) => typeof o[k] === 'string' && String(o[k]).length > 0);
}