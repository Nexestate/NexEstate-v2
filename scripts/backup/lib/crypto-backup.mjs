/**
 * NexEstate S4 dev toolkit — AES-256-GCM with passphrase (BACKUP_PASSPHRASE).
 * File layout: magic NXBK1 | salt 16 | iv 12 | authTag 16 | ciphertext
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

export const MAGIC = Buffer.from('NXBK1', 'ascii');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export function requirePassphrase(env = process.env) {
  const p = env.BACKUP_PASSPHRASE?.trim();
  if (!p) {
    throw new Error('BACKUP_PASSPHRASE is required (never log or commit it)');
  }
  return p;
}

export function deriveKey(passphrase, salt) {
  return scryptSync(passphrase, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
}

/** @param {Buffer} plaintext */
export function encryptBuffer(plaintext, passphrase) {
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveKey(passphrase, salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, authTag, ciphertext]);
}

/** @param {Buffer} blob */
export function decryptBuffer(blob, passphrase) {
  if (blob.length < MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN + 1) {
    throw new Error('encrypted blob too small');
  }
  if (!blob.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('invalid backup magic (expected NXBK1)');
  }
  let o = MAGIC.length;
  const salt = blob.subarray(o, (o += SALT_LEN));
  const iv = blob.subarray(o, (o += IV_LEN));
  const authTag = blob.subarray(o, (o += TAG_LEN));
  const ciphertext = blob.subarray(o);
  const key = deriveKey(passphrase, salt);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function decryptDryRun(blob, passphrase) {
  const plain = decryptBuffer(blob, passphrase);
  return { ok: true, plaintext_bytes: plain.length };
}