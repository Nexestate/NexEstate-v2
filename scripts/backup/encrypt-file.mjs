#!/usr/bin/env node
/**
 * Dev-only S4: encrypt/decrypt files with BACKUP_PASSPHRASE (AES-256-GCM).
 * Does not connect to Supabase or export production data.
 *
 * Usage:
 *   BACKUP_PASSPHRASE=... node scripts/backup/encrypt-file.mjs encrypt <in> <out.enc>
 *   BACKUP_PASSPHRASE=... node scripts/backup/encrypt-file.mjs decrypt <in.enc> <out>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { encryptBuffer, decryptBuffer, requirePassphrase } from './lib/crypto-backup.mjs';

const [, , mode, input, output] = process.argv;

if (!mode || !input || !output) {
  console.error('Usage: encrypt-file.mjs encrypt|decrypt <input> <output>');
  process.exit(2);
}

if (mode !== 'encrypt' && mode !== 'decrypt') {
  console.error('Mode must be encrypt or decrypt');
  process.exit(2);
}

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

try {
  if (mode === 'encrypt') {
    const plain = readFileSync(input);
    const enc = encryptBuffer(plain, passphrase);
    writeFileSync(output, enc);
    console.log(`encrypted ${plain.length} bytes -> ${output} (${enc.length} bytes)`);
  } else {
    const enc = readFileSync(input);
    const plain = decryptBuffer(enc, passphrase);
    writeFileSync(output, plain);
    console.log(`decrypted ${enc.length} bytes -> ${output} (${plain.length} bytes)`);
  }
} catch (e) {
  console.error(`FAIL ${mode}: ${e.message}`);
  process.exit(1);
}