#!/usr/bin/env node
/**
 * Encrypt an already-local dump folder. Never uploads. Never talks to Storage.
 *
 * Usage:
 *   BACKUP_PASSPHRASE=... node scripts/production-backup-encrypt-local.mjs <backup-folder-name>
 *
 * Passphrase must come from the owner vault / env. It is never written to git.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, statSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { encryptBuffer, requirePassphrase } from './backup/lib/crypto-backup.mjs';
import {
  assertApprovedLocalRoots,
  proposedEncryptedDestination,
  refuseExternalUploadArgs,
} from './lib/backup-destination-guard.mjs';

refuseExternalUploadArgs();
const { backupRoot } = assertApprovedLocalRoots();

const stamp = process.argv[2];
if (!stamp || stamp.startsWith('-') || stamp.includes('..') || stamp.includes('/') || stamp.includes('\\')) {
  console.error('Usage: node scripts/production-backup-encrypt-local.mjs <backup-folder-name>');
  process.exit(2);
}

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
}

const sourceDir = join(backupRoot, stamp);
if (!existsSync(sourceDir) || !statSync(sourceDir).isDirectory()) {
  console.error(`Missing local dump folder: ${sourceDir}`);
  process.exit(1);
}

const encryptedRoot = proposedEncryptedDestination(backupRoot);
const outDir = join(encryptedRoot, stamp);
mkdirSync(outDir, { recursive: true });

const skip = new Set(['MANIFEST.json']);
const written = [];
for (const name of readdirSync(sourceDir)) {
  if (skip.has(name) || name.endsWith('.enc')) continue;
  const src = join(sourceDir, name);
  if (!statSync(src).isFile()) continue;
  const plain = readFileSync(src);
  const enc = encryptBuffer(plain, passphrase);
  const dest = join(outDir, `${name}.enc`);
  writeFileSync(dest, enc);
  written.push({ file: `${name}.enc`, bytes: enc.length });
  console.log(`encrypted ${name} -> ${dest} (${enc.length} bytes)`);
}

writeFileSync(
  join(outDir, 'ENCRYPT_MANIFEST.json'),
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      project_ref: 'ynpdtbgmbunntckqmcaf',
      source_folder: stamp,
      algorithm: 'AES-256-GCM NXBK1',
      files: written,
      uploaded: false,
    },
    null,
    2,
  ),
  'utf8',
);

appendFileSync(
  join(backupRoot, 'backup-ops.log'),
  `${new Date().toISOString()} encrypt-local PASS ${stamp} files=${written.length}\n`,
  'utf8',
);

console.log(`Encrypted local dump to ${outDir}`);
console.log('No upload performed.');
