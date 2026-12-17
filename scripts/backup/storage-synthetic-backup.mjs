#!/usr/bin/env node
/**
 * Dev-only Storage backup simulation: manifest + encrypted bundle under fixtures/.
 * Does not call Supabase Storage APIs.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptBuffer, requirePassphrase } from './lib/crypto-backup.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const FIXTURE_ROOT = join(REPO_ROOT, 'fixtures/backup/synthetic');
const STORAGE_ROOT = join(FIXTURE_ROOT, 'storage');
const OBJECTS_JSON = join(STORAGE_ROOT, 'objects.json');
const OUT_ENC = join(STORAGE_ROOT, 'objects.json.enc');
const OUT_MANIFEST = join(STORAGE_ROOT, 'STORAGE_MANIFEST.json');

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

if (!existsSync(OBJECTS_JSON)) {
  console.error('Missing', OBJECTS_JSON);
  process.exit(1);
}

const plain = readFileSync(OBJECTS_JSON);
const plainHash = createHash('sha256').update(plain).digest('hex');
const enc = encryptBuffer(plain, passphrase);
mkdirSync(STORAGE_ROOT, { recursive: true });
writeFileSync(OUT_ENC, enc);
const encHash = createHash('sha256').update(enc).digest('hex');

const manifest = {
  version: 1,
  synthetic: true,
  kind: 'storage_bundle',
  artifact: 'objects.json.enc',
  plaintext_sha256: plainHash,
  encrypted_sha256: encHash,
  min_size_bytes: 64,
  captured_at: new Date().toISOString(),
};

writeFileSync(OUT_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log('PASS storage synthetic backup bundle');
console.log(`  artifact: ${OUT_ENC}`);
console.log(`  manifest: ${OUT_MANIFEST}`);