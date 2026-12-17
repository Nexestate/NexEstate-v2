/**
 * WP-BACKUP Wave 2 tests — synthetic only, no network.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { RETENTION_DEFAULTS, isExpired, planRetentionPrune } from './lib/retention-policy.mjs';
import { recommendProvider } from './lib/storage-providers.mjs';
import { buildBackupFailureNotification, emitBackupFailureAlert } from './lib/backup-failure-alert.mjs';

const SYNTHETIC_DEV_PASS = 'nexestate-s4-synthetic-fixture-dev-only';
const repoRoot = join(import.meta.dirname, '../..');

if (!process.env.BACKUP_PASSPHRASE?.trim()) {
  process.env.BACKUP_PASSPHRASE = SYNTHETIC_DEV_PASS;
}
process.env.BACKUP_ALERT_DRY_RUN = 'true';

let failed = 0;
const pass = (l) => console.log(`PASS ${l}`);
const fail = (l, d = '') => {
  console.log(`FAIL ${l}${d ? ` — ${d}` : ''}`);
  failed += 1;
};

if (RETENTION_DEFAULTS.daily !== 7) fail('retention daily');
else pass('retention defaults');

const old = { id: 'x', capturedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(), tier: 'daily' };
if (!isExpired(old, new Date())) fail('isExpired old daily');
else pass('isExpired');

const prune = planRetentionPrune([old]);
if (prune.prune.length !== 1) fail('planRetentionPrune');
else pass('planRetentionPrune');

const rec = recommendProvider(true);
if (rec.primary !== 'owner-existing-s3-compatible') fail('provider existing');
else pass('provider recommend existing');

const payload = buildBackupFailureNotification({
  jobId: 'test',
  step: 'verify',
  errorCode: 'CHECKSUM',
  errorMessage: 'synthetic',
});
if (!payload.dedupe_key.includes('test')) fail('alert dedupe');
else pass('backup failure alert shape');

emitBackupFailureAlert(payload);

const node = process.execPath;
const run = (script) =>
  spawnSync(node, [join(repoRoot, script)], {
    cwd: repoRoot,
    env: process.env,
    encoding: 'utf8',
  });

const wave2 = run('scripts/backup/run-wave2-drill.mjs');
if (wave2.status !== 0) fail('run-wave2-drill.mjs', wave2.stderr || wave2.stdout);
else pass('run-wave2-drill.mjs');

const s4 = run('scripts/backup/backup-s4.test.mjs');
if (s4.status !== 0) fail('backup-s4.test.mjs', s4.stderr);
else pass('backup-s4.test.mjs');

const reportPath = join(repoRoot, 'fixtures/backup/synthetic/drill-out/DRILL_REPORT.json');
if (!existsSync(reportPath)) fail('DRILL_REPORT.json missing');
else {
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  if (report.synthetic !== true) fail('DRILL_REPORT synthetic flag');
  else if (report.report_schema_version !== 2) fail('DRILL_REPORT schema v2');
  else if (report.rpo?.within_production_draft_target === undefined) fail('DRILL_REPORT rpo section');
  else if (!report.rto || report.rto.scope !== 'isolated_db_synthetic') fail('DRILL_REPORT rto section');
  else pass('DRILL_REPORT.json');
}

const storageReportPath = join(repoRoot, 'fixtures/backup/synthetic/drill-out/STORAGE_DRILL_REPORT.json');
if (!existsSync(storageReportPath)) fail('STORAGE_DRILL_REPORT.json missing');
else {
  const sReport = JSON.parse(readFileSync(storageReportPath, 'utf8'));
  if (sReport.kind !== 'storage_bundle_restore') fail('STORAGE_DRILL_REPORT kind');
  else if (sReport.rto?.scope !== 'storage_bundle_synthetic') fail('STORAGE_DRILL_REPORT rto');
  else pass('STORAGE_DRILL_REPORT.json');
}

console.log(failed === 0 ? '\nALL PASS (backup Wave 2 dev)' : `\n${failed} FAIL`);
process.exit(failed ? 1 : 0);