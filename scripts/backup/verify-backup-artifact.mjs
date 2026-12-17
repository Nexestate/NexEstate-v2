#!/usr/bin/env node
/**
 * Verify encrypted backup artifact: size, SHA-256, optional manifest match, decrypt dry-run.
 * Synthetic fixtures only unless owner-approved manifests are added later.
 *
 * Usage:
 *   BACKUP_PASSPHRASE=... node scripts/backup/verify-backup-artifact.mjs <file.enc> [manifest.json]
 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { decryptBuffer, decryptDryRun, requirePassphrase } from './lib/crypto-backup.mjs';

const artifactPath = process.argv[2];
const manifestPath = process.argv[3];

if (!artifactPath) {
  console.error('Usage: verify-backup-artifact.mjs <file.enc> [manifest.json]');
  process.exit(2);
}

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

let failed = 0;
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  failed += 1;
};
const pass = (msg) => console.log(`PASS ${msg}`);

let blob;
try {
  const st = statSync(artifactPath);
  if (st.size < 64) fail(`artifact too small (${st.size} bytes)`);
  else pass(`size ${st.size} bytes`);
  blob = readFileSync(artifactPath);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const sha256 = createHash('sha256').update(blob).digest('hex');
pass(`sha256 ${sha256}`);

/** @type {Record<string, unknown> | null} */
let manifest = null;
if (manifestPath) {
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (manifest.min_size_bytes && blob.length < manifest.min_size_bytes) {
      fail(`below manifest min_size_bytes (${manifest.min_size_bytes})`);
    } else if (manifest.min_size_bytes) {
      pass(`min_size_bytes ${manifest.min_size_bytes}`);
    }
    if (manifest.encrypted_sha256 && manifest.encrypted_sha256 !== sha256) {
      fail('encrypted_sha256 mismatch vs manifest');
    } else if (manifest.encrypted_sha256) {
      pass('encrypted_sha256 matches manifest');
    }
    if (manifest.synthetic !== true) {
      fail('manifest must mark synthetic:true for dev toolkit verify');
    } else {
      pass('manifest synthetic:true');
    }
  } catch (e) {
    fail(`manifest parse: ${e.message}`);
  }
}

try {
  const dry = decryptDryRun(blob, passphrase);
  pass(`decrypt dry-run ok (${dry.plaintext_bytes} plaintext bytes)`);
  if (manifest?.plaintext_sha256) {
    const plain = decryptBuffer(blob, passphrase);
    const plainHash = createHash('sha256').update(plain).digest('hex');
    if (plainHash !== manifest.plaintext_sha256) fail('plaintext_sha256 mismatch vs manifest');
    else pass('plaintext_sha256 matches manifest');
  }
} catch (e) {
  fail(`decrypt dry-run: ${e.message}`);
}

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nArtifact verification OK');