#!/usr/bin/env node
/**
 * Isolated local Postgres restore drill on decrypted synthetic SQL only.
 * Skips live restore gracefully when psql/Postgres is unavailable.
 */
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPORT_SCHEMA_VERSION,
  attachLegacyRpoRtoFields,
  buildRpoSection,
  buildRtoSection,
  redactDatabaseUrl,
} from './lib/drill-rpo-rto.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const DRILL_OUT = join(REPO_ROOT, 'fixtures/backup/synthetic/drill-out');
const RESTORED_SQL = join(DRILL_OUT, 'restored-sample.sql');
const REPORT_PATH = join(DRILL_OUT, 'DRILL_REPORT.json');

const dbUrl =
  process.env.BACKUP_VERIFY_DB_URL ||
  process.env.DB_URL ||
  'postgresql://postgres:postgres@127.0.0.1:54422/postgres';

function psql(database, sql, { file } = {}) {
  const base = dbUrl.replace(/\/[^/]+$/, `/${database}`);
  const args = [base, '-v', 'ON_ERROR_STOP=1', '-t', '-A'];
  if (file) args.push('-f', file);
  else args.push('-c', sql);
  return spawnSync('psql', args, {
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || 'postgres' },
  });
}

function writeReport(report) {
  attachLegacyRpoRtoFields(report);
  mkdirSync(DRILL_OUT, { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
}

if (!existsSync(RESTORED_SQL)) {
  console.error('Run restore-synthetic-drill.mjs first (missing restored-sample.sql)');
  process.exit(1);
}

const t0 = performance.now();
const restoreStartedAt = new Date().toISOString();
let backupCapturedAt = null;

const manifestPath = join(REPO_ROOT, 'fixtures/backup/synthetic/MANIFEST.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  backupCapturedAt = manifest.backup_simulated_at ?? null;
}

/** @type {Record<string, unknown>} */
const report = {
  report_schema_version: REPORT_SCHEMA_VERSION,
  kind: 'postgres_isolated_restore',
  synthetic: true,
  restored_sql: RESTORED_SQL,
  verify_database: {
    url_redacted: redactDatabaseUrl(dbUrl),
    env: process.env.BACKUP_VERIFY_DB_URL ? 'BACKUP_VERIFY_DB_URL' : process.env.DB_URL ? 'DB_URL' : 'default_local',
  },
  postgres_live: false,
  checks: [],
  timing_ms: {},
};

/** @type {Record<string, number | null>} */
const rtoPhases = {
  postgres_probe: null,
  create_database: null,
  apply_sql: null,
  post_restore_checks: null,
};

report.rpo = buildRpoSection({
  tier: 'daily_synthetic',
  backupCapturedAt,
  restoreStartedAt,
  synthetic: true,
});

const probeStart = performance.now();
const probe = spawnSync('psql', ['--version'], { shell: true, windowsHide: true });
rtoPhases.postgres_probe = Math.round(performance.now() - probeStart);

if (probe.status !== 0) {
  report.checks.push({ name: 'psql_available', ok: false, note: 'skipped live restore' });
  report.rto = buildRtoSection({
    scope: 'isolated_db_synthetic',
    synthetic: true,
    measuredMs: null,
    phases: rtoPhases,
    live: false,
  });
  report.timing_ms.total = Math.round(performance.now() - t0);
  writeReport(report);
  console.log('WARN psql not available — file-level drill only');
  console.log(`Wrote ${REPORT_PATH}`);
  process.exit(0);
}

report.checks.push({ name: 'psql_available', ok: true });

const stamp = Date.now();
const dbName = `nex_backup_wave2_${stamp}`;
const adminUrl = dbUrl.replace(/\/[^/]+$/, '/postgres');

const reachStart = performance.now();
const drop0 = spawnSync(
  'psql',
  [adminUrl, '-v', 'ON_ERROR_STOP=1', '-c', `DROP DATABASE IF EXISTS ${dbName}`],
  { shell: true, windowsHide: true, encoding: 'utf8' },
);
rtoPhases.postgres_probe = (rtoPhases.postgres_probe ?? 0) + Math.round(performance.now() - reachStart);

if (drop0.status !== 0) {
  report.checks.push({ name: 'postgres_reachable', ok: false });
  report.rto = buildRtoSection({
    scope: 'isolated_db_synthetic',
    synthetic: true,
    measuredMs: null,
    phases: rtoPhases,
    live: false,
  });
  report.timing_ms.total = Math.round(performance.now() - t0);
  writeReport(report);
  console.log('WARN local postgres unreachable — file-level drill only');
  process.exit(0);
}

report.checks.push({ name: 'postgres_reachable', ok: true });

const restoreStart = performance.now();
let failed = false;
try {
  const c1Start = performance.now();
  const c1 = psql('postgres', `CREATE DATABASE ${dbName}`);
  rtoPhases.create_database = Math.round(performance.now() - c1Start);
  if (c1.status !== 0) throw new Error(c1.stderr || 'CREATE DATABASE failed');

  const c2Start = performance.now();
  const c2 = psql(dbName, null, { file: RESTORED_SQL });
  rtoPhases.apply_sql = Math.round(performance.now() - c2Start);
  if (c2.status !== 0) throw new Error(c2.stderr || 'restore SQL failed');

  const checksStart = performance.now();
  const checks = [
    { name: 'probe_rows', sql: 'SELECT count(*)::int FROM synthetic_backup_probe;', want: '2' },
    {
      name: 'migration_rows',
      sql: 'SELECT count(*)::int FROM synthetic_schema_migrations;',
      want: '1',
    },
    {
      name: 'rls_enabled',
      sql: `SELECT relrowsecurity FROM pg_class WHERE relname = 'synthetic_backup_probe';`,
      want: 't',
    },
    {
      name: 'policy_count',
      sql: `SELECT count(*)::int FROM pg_policies WHERE tablename = 'synthetic_backup_probe';`,
      want: '2',
    },
  ];

  for (const chk of checks) {
    const r = psql(dbName, chk.sql);
    const out = (r.stdout || '').trim();
    const ok = r.status === 0 && out === chk.want;
    report.checks.push({ name: chk.name, ok, expected: chk.want, actual: out });
    if (!ok) failed = true;
  }
  rtoPhases.post_restore_checks = Math.round(performance.now() - checksStart);
  report.postgres_live = true;
} catch (e) {
  report.checks.push({ name: 'live_restore', ok: false, error: String(e.message || e) });
  failed = true;
} finally {
  spawnSync(
    'psql',
    [adminUrl, '-c', `DROP DATABASE IF EXISTS ${dbName}`],
    { shell: true, windowsHide: true },
  );
}

const restoreEnd = performance.now();
const measuredRto = report.postgres_live ? Math.round(restoreEnd - restoreStart) : null;

report.rto = buildRtoSection({
  scope: 'isolated_db_synthetic',
  synthetic: true,
  measuredMs: measuredRto,
  phases: rtoPhases,
  live: Boolean(report.postgres_live),
});

report.timing_ms = {
  ...rtoPhases,
  live_restore_block: measuredRto,
  total: Math.round(performance.now() - t0),
};

writeReport(report);

if (failed) {
  console.error('FAIL isolated postgres drill — see', REPORT_PATH);
  process.exit(1);
}

console.log('PASS isolated postgres drill');
console.log(`  postgres_live: ${report.postgres_live}`);
console.log(`  rto.measured_restore_verify_ms: ${report.rto?.measured_restore_verify_ms ?? 'n/a'}`);
console.log(`  rpo.measured_data_loss_minutes: ${report.rpo?.measured_data_loss_minutes ?? 'n/a'}`);
console.log(`  report: ${REPORT_PATH}`);