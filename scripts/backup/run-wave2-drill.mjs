#!/usr/bin/env node
/**
 * WP-BACKUP Wave 2 orchestrator — synthetic fixtures only, no remote export.
 */
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptBuffer, requirePassphrase } from './lib/crypto-backup.mjs';
import { emitBackupFailureAlert, buildBackupFailureNotification } from './lib/backup-failure-alert.mjs';
import { recommendProvider } from './lib/storage-providers.mjs';
import { describeKeyMaterial } from './lib/key-management.mjs';
import { RETENTION_DEFAULTS, planRetentionPrune } from './lib/retention-policy.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const node = process.execPath;

const started = performance.now();
let jobId = `wave2-${Date.now()}`;

try {
  requirePassphrase();
} catch (e) {
  const alert = buildBackupFailureNotification({
    jobId,
    step: 'preflight',
    errorCode: 'MISSING_PASSPHRASE',
    errorMessage: e.message,
  });
  emitBackupFailureAlert(alert);
  console.error(e.message);
  process.exit(2);
}

function run(relScript, args = []) {
  const script = join(REPO_ROOT, relScript);
  const r = spawnSync(node, [script, ...args], {
    cwd: REPO_ROOT,
    env: process.env,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    const alert = buildBackupFailureNotification({
      jobId,
      step: relScript,
      errorCode: 'SCRIPT_FAILED',
      errorMessage: (r.stderr || r.stdout || '').slice(0, 500),
    });
    emitBackupFailureAlert(alert);
    throw new Error(`${relScript} exited ${r.status}`);
  }
  return r.stdout;
}

// Refresh encrypted DB artifact + manifest timestamp (synthetic).
const fixtureSql = join(REPO_ROOT, 'fixtures/backup/synthetic/sample.sql');
const fixtureEnc = join(REPO_ROOT, 'fixtures/backup/synthetic/sample.sql.enc');
const manifestPath = join(REPO_ROOT, 'fixtures/backup/synthetic/MANIFEST.json');
const passphrase = requirePassphrase();
const plain = readFileSync(fixtureSql);
const enc = encryptBuffer(plain, passphrase);
writeFileSync(fixtureEnc, enc);
const plaintext_sha256 = createHash('sha256').update(plain).digest('hex');
const encrypted_sha256 = createHash('sha256').update(enc).digest('hex');
const backup_simulated_at = new Date().toISOString();
writeFileSync(
  manifestPath,
  `${JSON.stringify(
    {
      version: 2,
      artifact: 'sample.sql.enc',
      synthetic: true,
      min_size_bytes: 64,
      plaintext_sha256,
      encrypted_sha256,
      backup_simulated_at,
      retention_policy: RETENTION_DEFAULTS,
    },
    null,
    2,
  )}\n`,
);

run('scripts/backup/verify-backup-artifact.mjs', [fixtureEnc, manifestPath]);
run('scripts/backup/restore-synthetic-drill.mjs');
run('scripts/backup/storage-synthetic-backup.mjs');
run('scripts/backup/storage-synthetic-restore-verify.mjs');
run('scripts/backup/restore-isolated-postgres-drill.mjs');

const retentionDemo = planRetentionPrune(
  [
    { id: 'd1', capturedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), tier: 'daily' },
    { id: 'd-old', capturedAt: new Date(Date.now() - 20 * 86_400_000).toISOString(), tier: 'daily' },
  ],
  new Date(),
);

const summary = {
  job_id: jobId,
  synthetic: true,
  elapsed_ms: Math.round(performance.now() - started),
  retention_demo: retentionDemo,
  key_material: describeKeyMaterial(),
  provider_recommendation: recommendProvider(
    process.env.OWNER_HAS_EXISTING_OBJECT_STORAGE === 'true',
  ),
};

console.log('\n=== WP-BACKUP Wave 2 synthetic drill OK ===');
console.log(JSON.stringify(summary, null, 2));