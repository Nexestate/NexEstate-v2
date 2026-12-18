#!/usr/bin/env node
/**
 * Integrity check for a local logical-backup MANIFEST.json (SHA-256).
 * Does not contact production. Does not upload.
 *
 * Usage:
 *   node scripts/verify-backup-manifest.mjs [backup-folder-name]
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertApprovedLocalRoots,
  refuseExternalUploadArgs,
} from './lib/backup-destination-guard.mjs';

refuseExternalUploadArgs();
const { backupRoot } = assertApprovedLocalRoots();

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function latestManifestDir() {
  const dirs = readdirSync(backupRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(backupRoot, d.name, 'MANIFEST.json')))
    .map((d) => d.name)
    .sort();
  if (!dirs.length) throw new Error('No MANIFEST.json found under backup root');
  return dirs[dirs.length - 1];
}

let stamp;
try {
  stamp = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : latestManifestDir();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

if (stamp.includes('..') || stamp.includes('/') || stamp.includes('\\')) {
  console.error('Refusing verify: backup folder name must be a single local directory name');
  process.exit(2);
}

const dir = join(backupRoot, stamp);
const manifestPath = join(dir, 'MANIFEST.json');
if (!existsSync(manifestPath)) {
  console.error(`Missing ${manifestPath}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (manifest.project_ref && manifest.project_ref !== 'ynpdtbgmbunntckqmcaf') {
  console.error(`FAIL project_ref ${manifest.project_ref}`);
  process.exit(1);
}

let ok = true;
for (const entry of manifest.files ?? []) {
  const path = join(dir, entry.file);
  if (!existsSync(path)) {
    console.error(`FAIL missing ${entry.file}`);
    ok = false;
    continue;
  }
  const bytes = statSync(path).size;
  const hash = sha256File(path);
  if (bytes !== entry.bytes || hash !== entry.sha256) {
    console.error(`FAIL ${entry.file} expected sha256=${entry.sha256} bytes=${entry.bytes} got sha256=${hash} bytes=${bytes}`);
    ok = false;
  } else {
    console.log(`PASS ${entry.file} sha256=${hash}`);
  }
}

if (manifest.storage_objects_included) {
  console.error('FAIL manifest claims Storage objects were included; this verifier is dump-only');
  ok = false;
}

appendFileSync(
  join(backupRoot, 'backup-ops.log'),
  `${new Date().toISOString()} verify-manifest ${ok ? 'PASS' : 'FAIL'} ${stamp}\n`,
  'utf8',
);

console.log(ok ? `\nManifest integrity OK: ${dir}` : `\nManifest integrity FAILED: ${dir}`);
process.exit(ok ? 0 : 1);
