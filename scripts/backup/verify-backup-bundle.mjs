#!/usr/bin/env node
/**
 * Validates a backup folder: SHA-256 vs MANIFEST.json, structure, lease count line, limitations ack.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'NexEstate-prod-backups');
const stamp = process.argv[2];
if (!stamp || stamp.includes('..')) {
  console.error('Usage: node scripts/backup/verify-backup-bundle.mjs <folder-name>');
  process.exit(2);
}

const dir = join(root, stamp);
if (!existsSync(dir)) {
  console.error('Missing', dir);
  process.exit(1);
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function mustContain(path, needles) {
  const text = readFileSync(path, 'utf8');
  for (const n of needles) {
    if (!text.includes(n)) return n;
  }
  return null;
}

let ok = true;
const manifestPath = join(dir, 'MANIFEST.json');
if (!existsSync(manifestPath)) {
  console.error('FAIL missing MANIFEST.json — use scripts/backup/run-full-logical-backup.mjs');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
for (const art of manifest.artifacts ?? []) {
  if (art.status !== 'ok' && art.required) {
    console.error('FAIL required artifact', art.file, art.status);
    ok = false;
    continue;
  }
  const p = join(dir, art.file);
  if (!existsSync(p)) {
    if (art.required) {
      console.error('FAIL missing', art.file);
      ok = false;
    }
    continue;
  }
  const hash = sha256(p);
  if (art.sha256 && hash !== art.sha256) {
    console.error('FAIL checksum', art.file);
    ok = false;
  } else {
    console.log('OK sha256', art.file);
  }
}

const schema = join(dir, 'schema-public-auth-storage.sql');
if (existsSync(schema)) {
  const miss = mustContain(schema, ['CREATE TABLE', 'public']);
  if (miss) {
    console.error('FAIL schema missing', miss);
    ok = false;
  } else console.log('PASS schema DDL present');
}

const data = join(dir, 'data-public.sql');
if (existsSync(data) && statSync(data).size < 500) {
  console.error('FAIL data-public suspiciously small');
  ok = false;
} else if (existsSync(data)) {
  console.log('PASS data-public non-trivial size');
}

const leaseCount = join(dir, 'public-lease-count.txt');
if (existsSync(leaseCount)) {
  console.log('INFO lease count line:', readFileSync(leaseCount, 'utf8').trim());
}

const authData = join(dir, 'data-auth-users-identities.sql');
if (!existsSync(authData)) {
  console.warn('WARN no auth users dump — login restore not proven');
}

const storageMeta = join(dir, 'data-storage-metadata.sql');
if (!existsSync(storageMeta)) {
  console.warn('WARN no storage metadata dump');
}

console.log('\nLimitations (must understand before calling backup complete):');
for (const line of manifest.limitations ?? []) console.log(' -', line);

process.exit(ok ? 0 : 1);