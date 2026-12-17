#!/usr/bin/env node
/**
 * Dev-only Storage restore drill: decrypt fixture bundle, verify manifest + object inventory.
 */
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decryptBuffer, requirePassphrase } from './lib/crypto-backup.mjs';
import {
  REPORT_SCHEMA_VERSION,
  attachLegacyRpoRtoFields,
  buildRpoSection,
  buildRtoSection,
} from './lib/drill-rpo-rto.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const STORAGE_ROOT = join(REPO_ROOT, 'fixtures/backup/synthetic/storage');
const DRILL_OUT = join(REPO_ROOT, 'fixtures/backup/synthetic/drill-out');
const ENC_PATH = join(STORAGE_ROOT, 'objects.json.enc');
const MANIFEST_PATH = join(STORAGE_ROOT, 'STORAGE_MANIFEST.json');
const REPORT_PATH = join(DRILL_OUT, 'STORAGE_DRILL_REPORT.json');

const EXPECTED_BUCKETS = ['property-media', 'tenant-docs', 'signed-contracts'];
const MARKER = 'NEXESTATE_STORAGE_SYNTHETIC';

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

if (!existsSync(ENC_PATH) || !existsSync(MANIFEST_PATH)) {
  console.error('Run storage-synthetic-backup.mjs first (missing enc or STORAGE_MANIFEST.json)');
  process.exit(1);
}

const t0 = performance.now();
const restoreStartedAt = new Date().toISOString();
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

/** @type {Record<string, unknown>} */
const report = {
  report_schema_version: REPORT_SCHEMA_VERSION,
  kind: 'storage_bundle_restore',
  synthetic: true,
  artifact_enc: ENC_PATH,
  storage_manifest: MANIFEST_PATH,
  checks: [],
  timing_ms: {},
};

const decryptStart = performance.now();
let failed = false;

try {
  const encBlob = readFileSync(ENC_PATH);
  const encHash = createHash('sha256').update(encBlob).digest('hex');
  if (manifest.encrypted_sha256 && manifest.encrypted_sha256 !== encHash) {
    report.checks.push({ name: 'encrypted_sha256', ok: false, expected: manifest.encrypted_sha256, actual: encHash });
    failed = true;
  } else {
    report.checks.push({ name: 'encrypted_sha256', ok: true });
  }

  const plain = decryptBuffer(encBlob, passphrase);
  const plainHash = createHash('sha256').update(plain).digest('hex');
  if (manifest.plaintext_sha256 && manifest.plaintext_sha256 !== plainHash) {
    report.checks.push({ name: 'plaintext_sha256', ok: false });
    failed = true;
  } else {
    report.checks.push({ name: 'plaintext_sha256', ok: true });
  }

  const inventory = JSON.parse(plain.toString('utf8'));
  if (inventory.synthetic !== true) {
    report.checks.push({ name: 'inventory_synthetic_flag', ok: false });
    failed = true;
  } else {
    report.checks.push({ name: 'inventory_synthetic_flag', ok: true });
  }

  const buckets = inventory.buckets || [];
  const names = buckets.map((b) => b.name).sort();
  const expectedSorted = [...EXPECTED_BUCKETS].sort();
  const namesOk =
    names.length === expectedSorted.length && names.every((n, i) => n === expectedSorted[i]);
  report.checks.push({
    name: 'expected_buckets',
    ok: namesOk,
    expected: expectedSorted,
    actual: names,
  });
  if (!namesOk) failed = true;

  let objectCount = 0;
  let totalBytes = 0;
  for (const b of buckets) {
    for (const o of b.objects || []) {
      objectCount += 1;
      totalBytes += Number(o.bytes) || 0;
    }
  }
  const countOk = objectCount === 4 && totalBytes === 15_360;
  report.checks.push({
    name: 'object_inventory',
    ok: countOk,
    object_count: objectCount,
    total_bytes: totalBytes,
  });
  if (!countOk) failed = true;

  const markerOk = inventory.marker === MARKER && inventory.project_ref === 'ynpdtbgmbunntckqmcaf';
  report.checks.push({ name: 'fixture_marker', ok: markerOk });
  if (!markerOk) failed = true;

  report.inventory_summary = { bucket_count: buckets.length, object_count: objectCount, total_bytes: totalBytes };
} catch (e) {
  report.checks.push({ name: 'decrypt_parse', ok: false, error: String(e.message || e) });
  failed = true;
}

const decryptEnd = performance.now();
report.rpo = buildRpoSection({
  tier: 'storage_synthetic',
  backupCapturedAt: manifest.captured_at ?? null,
  restoreStartedAt,
  synthetic: true,
});
report.rto = buildRtoSection({
  scope: 'storage_bundle_synthetic',
  synthetic: true,
  measuredMs: Math.round(decryptEnd - decryptStart),
  phases: {
    decrypt_and_verify: Math.round(decryptEnd - decryptStart),
  },
  live: true,
});
attachLegacyRpoRtoFields(report);
report.timing_ms = {
  decrypt_verify: Math.round(decryptEnd - decryptStart),
  total: Math.round(performance.now() - t0),
};

mkdirSync(DRILL_OUT, { recursive: true });
writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);

if (failed) {
  console.error('FAIL storage synthetic restore — see', REPORT_PATH);
  process.exit(1);
}

console.log('PASS storage synthetic restore verify');
console.log(`  objects: ${report.inventory_summary?.object_count}`);
console.log(`  measured_rto_ms: ${report.measured_rto_ms}`);
console.log(`  report: ${REPORT_PATH}`);