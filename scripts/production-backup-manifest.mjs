#!/usr/bin/env node
/**
 * After a logical backup, write a SHA-256 manifest next to the dump folder.
 * Local only. Does not upload. Does not download Storage objects.
 *
 * Usage:
 *   node scripts/production-backup-manifest.mjs [backup-folder-name]
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertApprovedLocalRoots,
  refuseExternalUploadArgs,
} from './lib/backup-destination-guard.mjs';

refuseExternalUploadArgs();
const { backupRoot } = assertApprovedLocalRoots();

const REQUIRED = [
  'schema-public-auth-storage.sql',
  'roles.sql',
  'data-public.sql',
];

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function latestRunDir() {
  const dirs = readdirSync(backupRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}T/.test(d.name))
    .map((d) => d.name)
    .sort();
  if (!dirs.length) throw new Error(`No timestamped backup folders under ${backupRoot}`);
  return dirs[dirs.length - 1];
}

const stamp = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : latestRunDir();
if (stamp.includes('..') || stamp.includes('/') || stamp.includes('\\')) {
  console.error('Refusing manifest: backup folder name must be a single local directory name');
  process.exit(2);
}

const dir = join(backupRoot, stamp);
if (!existsSync(dir)) {
  console.error(`Missing backup folder: ${dir}`);
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((name) => name !== 'MANIFEST.json')
  .map((name) => {
    const path = join(dir, name);
    const st = statSync(path);
    if (!st.isFile()) return null;
    return {
      file: name,
      bytes: st.size,
      sha256: sha256File(path),
    };
  })
  .filter(Boolean)
  .sort((a, b) => a.file.localeCompare(b.file));

const missing = REQUIRED.filter((name) => !files.some((f) => f.file === name && f.bytes >= 32));
const manifest = {
  generated_at: new Date().toISOString(),
  project_ref: 'ynpdtbgmbunntckqmcaf',
  backup_folder: stamp,
  backup_root: backupRoot,
  algorithm: 'sha256',
  files,
  required_present: missing.length === 0,
  missing_required: missing,
  storage_objects_included: false,
  uploaded: false,
};

mkdirSync(backupRoot, { recursive: true });
const manifestPath = join(dir, 'MANIFEST.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
appendFileSync(
  join(backupRoot, 'backup-ops.log'),
  `${new Date().toISOString()} manifest ${missing.length ? 'FAIL' : 'PASS'} ${stamp} files=${files.length}\n`,
  'utf8',
);

console.log(`Wrote ${manifestPath}`);
for (const f of files) {
  console.log(`${f.file} bytes=${f.bytes} sha256=${f.sha256}`);
}
if (missing.length) {
  console.error(`Missing required dump files: ${missing.join(', ')}`);
  process.exit(1);
}
console.log('Manifest OK (local only, no upload).');
