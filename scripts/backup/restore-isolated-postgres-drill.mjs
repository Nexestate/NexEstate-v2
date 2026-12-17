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

if (!existsSync(RESTORED_SQL)) {
  console.error('Run restore-synthetic-drill.mjs first (missing restored-sample.sql)');
  process.exit(1);
}

const t0 = performance.now();
/** @type {Record<string, unknown>} */
const report = {
  synthetic: true,
  restored_sql: RESTORED_SQL,
  postgres_live: false,
  checks: [],
  timing_ms: {},
  measured_rpo_minutes: null,
  measured_rto_ms: null,
};

const manifestPath = join(REPO_ROOT, 'fixtures/backup/synthetic/MANIFEST.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.backup_simulated_at) {
    const ageMin = (Date.now() - new Date(manifest.backup_simulated_at).getTime()) / 60_000;
    report.measured_rpo_minutes = Math.round(ageMin * 100) / 100;
  }
}

const probe = spawnSync('psql', ['--version'], { shell: true, windowsHide: true });
if (probe.status !== 0) {
  report.checks.push({ name: 'psql_available', ok: false, note: 'skipped live restore' });
  report.timing_ms.total = Math.round(performance.now() - t0);
  mkdirSync(DRILL_OUT, { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  console.log('WARN psql not available — file-level drill only');
  console.log(`Wrote ${REPORT_PATH}`);
  process.exit(0);
}

const stamp = Date.now();
const dbName = `nex_backup_wave2_${stamp}`;
const adminUrl = dbUrl.replace(/\/[^/]+$/, '/postgres');

const drop0 = spawnSync(
  'psql',
  [adminUrl, '-v', 'ON_ERROR_STOP=1', '-c', `DROP DATABASE IF EXISTS ${dbName}`],
  { shell: true, windowsHide: true, encoding: 'utf8' },
);
if (drop0.status !== 0) {
  report.checks.push({ name: 'postgres_reachable', ok: false });
  report.timing_ms.total = Math.round(performance.now() - t0);
  mkdirSync(DRILL_OUT, { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  console.log('WARN local postgres unreachable — file-level drill only');
  process.exit(0);
}

const restoreStart = performance.now();
let failed = false;
try {
  const c1 = psql('postgres', `CREATE DATABASE ${dbName}`);
  if (c1.status !== 0) throw new Error(c1.stderr || 'CREATE DATABASE failed');

  const c2 = psql(dbName, null, { file: RESTORED_SQL });
  if (c2.status !== 0) throw new Error(c2.stderr || 'restore SQL failed');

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
report.measured_rto_ms = Math.round(restoreEnd - restoreStart);
report.timing_ms.total = Math.round(performance.now() - t0);

mkdirSync(DRILL_OUT, { recursive: true });
writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);

if (failed) {
  console.error('FAIL isolated postgres drill — see', REPORT_PATH);
  process.exit(1);
}

console.log('PASS isolated postgres drill');
console.log(`  measured_rto_ms: ${report.measured_rto_ms}`);
console.log(`  measured_rpo_minutes: ${report.measured_rpo_minutes}`);
console.log(`  report: ${REPORT_PATH}`);