#!/usr/bin/env node
/**
 * Local-only: verify finance draft migrations (6 files) on a fresh DB after `supabase db reset`.
 * Also asserts renamed ids 240000/241000 are absent from schema_migrations.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dir = dirname(fileURLToPath(import.meta.url));
const API = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
if (!/127\.0\.0\.1|localhost/.test(API)) {
  console.error('Refusing non-local URL');
  process.exit(1);
}

const FINANCE_DRAFTS = [
  'supabase/draft/sql/20261209160000_finance_phase_b_core.sql',
  'supabase/draft/sql/20261209210000_finance_phase_b_services.sql',
  'supabase/draft/sql/20261209220000_finance_phase_b_extended.sql',
  'supabase/draft/sql/20261209230000_finance_meters_phase_d.sql',
  'supabase/draft/sql/20261209233100_finance_phase_cd.sql',
  'supabase/draft/sql/20261209233200_finance_renewal_and_meter_alloc.sql',
];

function dockerPsql(input) {
  return spawnSync(
    'docker',
    ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input, encoding: 'utf8' },
  );
}

function dockerPsqlQuery(sql) {
  return spawnSync(
    'docker',
    ['exec', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A', '-c', sql],
    { encoding: 'utf8' },
  );
}

function applyFile(rel) {
  const full = join(__dir, '..', rel);
  if (!existsSync(full)) return { ok: false, detail: `missing ${rel}` };
  const sql = readFileSync(full, 'utf8');
  const r = dockerPsql(sql);
  return { ok: r.status === 0, detail: (r.stderr || r.stdout || '').trim().slice(-400) };
}

const doReset = process.argv.includes('--reset');
const results = {};

function applySchemaSql() {
  const schemaPath = join(__dir, '..', 'schema.sql');
  if (!existsSync(schemaPath)) return { ok: false, detail: 'missing schema.sql' };
  const sql = readFileSync(schemaPath, 'utf8');
  const r = dockerPsql(sql);
  return { ok: r.status === 0, detail: (r.stderr || '').trim().slice(-300) };
}

const REPO_MIGRATIONS = [
  'supabase/migrations/20261010120000_support_and_import_batches.sql',
  'supabase/migrations/20261017130000_tenant_document_files.sql',
];

if (doReset) {
  const reset = spawnSync('npx', ['supabase', 'db', 'reset', '--yes'], {
    cwd: join(__dir, '..'),
    encoding: 'utf8',
    shell: true,
  });
  results.db_reset = reset.status === 0 ? 'PASS' : `FAIL ${(reset.stderr || '').slice(0, 200)}`;
  const s1 = applySchemaSql();
  results.schema_sql = s1.ok ? 'PASS' : `FAIL ${s1.detail}`;
  const s2 = applySchemaSql();
  results.schema_sql_idempotent = s2.ok ? 'PASS' : `FAIL ${s2.detail}`;
  for (const m of REPO_MIGRATIONS) {
    const { ok, detail } = applyFile(m);
    results[`apply_${m.split('/').pop()}`] = ok ? 'PASS' : `FAIL ${detail}`;
  }
}

for (const f of FINANCE_DRAFTS) {
  const { ok, detail } = applyFile(f);
  results[`apply_${f.split('/').pop()}`] = ok ? 'PASS' : `FAIL ${detail}`;
}

const hist = dockerPsqlQuery(
  "SELECT string_agg(version, ',') FROM supabase_migrations.schema_migrations WHERE version IN ('20261209240000','20261209241000');",
);
const bad = (hist.stdout || '').trim();
results.no_invalid_migration_ids = bad === '' ? 'PASS' : `FAIL found ${bad}`;

const fn = dockerPsqlQuery(
  "SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='finance_charge_meter_reading';",
);
results.rpc_meter_charge = fn.stdout?.trim() === '1' ? 'PASS' : `FAIL count=${fn.stdout?.trim()}`;

const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}${v === 'PASS' ? '' : `  ${v}`}`);
console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
process.exit(failed.length ? 1 : 0);