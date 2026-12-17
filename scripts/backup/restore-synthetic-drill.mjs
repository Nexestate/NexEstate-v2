#!/usr/bin/env node
/**
 * Dev-only restore drill on fixtures/backup/synthetic/ — no remote DB, no production dumps.
 *
 * Usage:
 *   BACKUP_PASSPHRASE=... node scripts/backup/restore-synthetic-drill.mjs
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decryptBuffer, encryptBuffer, requirePassphrase } from './lib/crypto-backup.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const FIXTURE_ROOT = join(REPO_ROOT, 'fixtures/backup/synthetic');
const DRILL_OUT = join(FIXTURE_ROOT, 'drill-out');

function assertUnderSynthetic(absPath) {
  const normalized = resolve(absPath);
  const base = resolve(FIXTURE_ROOT);
  if (!normalized.startsWith(base + '\\') && !normalized.startsWith(base + '/')) {
    throw new Error(`Refusing path outside fixtures/backup/synthetic: ${absPath}`);
  }
}

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

if (!existsSync(FIXTURE_ROOT)) {
  console.error('Missing fixtures/backup/synthetic/');
  process.exit(1);
}

const sampleSql = join(FIXTURE_ROOT, 'sample.sql');
const sampleEnc = join(FIXTURE_ROOT, 'sample.sql.enc');
const manifestPath = join(FIXTURE_ROOT, 'MANIFEST.json');

if (!existsSync(sampleSql)) {
  console.error('Missing sample.sql fixture');
  process.exit(1);
}

assertUnderSynthetic(sampleSql);
assertUnderSynthetic(DRILL_OUT);

const plain = readFileSync(sampleSql);
const plainHash = createHash('sha256').update(plain).digest('hex');

if (!existsSync(sampleEnc)) {
  console.log('sample.sql.enc missing — creating from fixture (dev only)');
  const enc = encryptBuffer(plain, passphrase);
  writeFileSync(sampleEnc, enc);
}

assertUnderSynthetic(sampleEnc);
const encBlob = readFileSync(sampleEnc);

mkdirSync(DRILL_OUT, { recursive: true });
const priorRestored = join(DRILL_OUT, 'restored-sample.sql');
if (existsSync(priorRestored)) {
  assertUnderSynthetic(priorRestored);
  rmSync(priorRestored, { force: true });
}

const restored = join(DRILL_OUT, 'restored-sample.sql');
assertUnderSynthetic(restored);

const decrypted = decryptBuffer(encBlob, passphrase);
writeFileSync(restored, decrypted);

const restoredHash = createHash('sha256').update(decrypted).digest('hex');
if (restoredHash !== plainHash) {
  console.error('FAIL restored plaintext hash mismatch');
  process.exit(1);
}

const text = decrypted.toString('utf8');
if (!/NEXESTATE_S4_SYNTHETIC/.test(text)) {
  console.error('FAIL missing NEXESTATE_S4_SYNTHETIC marker');
  process.exit(1);
}
if (!/synthetic_wave2_fixture/.test(text)) {
  console.error('FAIL missing synthetic_wave2_fixture marker');
  process.exit(1);
}

if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.plaintext_sha256 && manifest.plaintext_sha256 !== plainHash) {
    console.error('FAIL manifest plaintext_sha256 mismatch');
    process.exit(1);
  }
}

console.log('PASS synthetic restore drill');
console.log(`  fixture: ${FIXTURE_ROOT}`);
console.log(`  restored: ${restored}`);
console.log(`  plaintext_sha256: ${plainHash}`);
process.exit(0);