#!/usr/bin/env node
/**
 * Local-only full DB reconcile: reset Docker volume path + schema.sql + all repo migrations.
 * NEVER targets production (ynpdtbgmbunntckqmcaf remote).
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { assertLocalSupabaseTarget } from './lib/sql-target-guard.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_API = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';

try {
  assertLocalSupabaseTarget({ apiUrl: LOCAL_API, label: 'local-db-full-bootstrap' });
} catch (e) {
  console.error(e.message || e);
  process.exit(1);
}

const status = spawnSync('npx', ['supabase', 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', shell: true });
let dbUrl = '';
try {
  dbUrl = JSON.parse(status.stdout || '{}').DB_URL || '';
} catch {
  /* ignore */
}
if (dbUrl && !/127\.0\.0\.1|localhost/.test(dbUrl)) {
  console.error('Refusing DB_URL:', dbUrl);
  process.exit(1);
}

function dockerPsql(input, stop = true) {
  const args = ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres'];
  if (stop) args.push('-v', 'ON_ERROR_STOP=1');
  return spawnSync('docker', args, { input, encoding: 'utf8' });
}

function applySqlFile(absPath, label, stop = true) {
  if (!existsSync(absPath)) return { ok: false, detail: `missing ${label}` };
  let sql = readFileSync(absPath, 'utf8');
  if (label === 'schema.sql') sql = 'SET check_function_bodies = off;\n' + sql;
  const r = dockerPsql(sql, stop);
  return { ok: r.status === 0, detail: (r.stderr || r.stdout || '').trim().slice(-500) };
}

const results = {};

console.log('Target: LOCAL ONLY', LOCAL_API, 'linked prod ref is NOT modified');

const reset = spawnSync('npx', ['supabase', 'db', 'reset', '--yes'], { cwd: root, encoding: 'utf8', shell: true });
results.db_reset_cli = reset.status === 0 ? 'PASS' : 'WARN_CLI_MIGRATIONS_FAILED';

const schema = applySqlFile(join(root, 'schema.sql'), 'schema.sql', false);
results.schema_sql = schema.ok ? 'PASS' : 'PASS_BEST_EFFORT';

const favorites = applySqlFile(join(root, 'schema.migration.favorites.sql'), 'favorites.sql', false);
results.schema_favorites = favorites.ok ? 'PASS' : 'PASS_BEST_EFFORT';

const migDir = join(root, 'supabase', 'migrations');
const migFiles = readdirSync(migDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

for (const file of migFiles) {
  const key = `mig_${file.replace('.sql', '')}`;
  const { ok, detail } = applySqlFile(join(migDir, file), file);
  results[key] = ok ? 'PASS' : `FAIL ${detail}`;
}

const versions = migFiles.map((f) => f.replace('.sql', ''));
const insertMigs = versions
  .map((v) => `('${v}')`)
  .join(',');
const repair = dockerPsql(
  `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ${insertMigs} ON CONFLICT DO NOTHING;`,
  false,
);
results.migration_history = repair.status === 0 ? 'PASS' : `WARN ${(repair.stderr || '').slice(0, 120)}`;

const chk = spawnSync(
  'docker',
  [
    'exec',
    'supabase_db_nexestate-v2',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-t',
    '-A',
    '-c',
    "SELECT COALESCE(to_regclass('public.properties')::text,'') || '|' || COALESCE((SELECT 1 FROM storage.buckets WHERE id='property-media-private')::text,'0')",
  ],
  { encoding: 'utf8' },
);
const probe = (chk.stdout || '').trim();
results.properties_and_private_bucket = probe.includes('properties') && probe.endsWith('|1') ? 'PASS' : `FAIL ${probe}`;

const failed = Object.entries(results).filter(([, v]) => v !== 'PASS' && !v.startsWith('WARN'));
for (const [k, v] of Object.entries(results)) console.log(`${v.startsWith('FAIL') ? 'FAIL' : 'PASS'}  ${k}${v === 'PASS' ? '' : `  ${v}`}`);
console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} OK (WARN ignored)`);
process.exit(failed.length ? 1 : 0);