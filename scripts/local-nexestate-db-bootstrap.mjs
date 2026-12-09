#!/usr/bin/env node
/**
 * Local-only: rebuild NexEstate DB (schema.sql + repo migrations). Never targets prod.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dir = dirname(fileURLToPath(import.meta.url));
const root = join(__dir, '..');

function dockerPsql(input, stop = true) {
  const args = ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres'];
  if (stop) args.push('-v', 'ON_ERROR_STOP=1');
  return spawnSync('docker', args, { input, encoding: 'utf8' });
}

function applyFile(rel) {
  const full = join(root, rel);
  if (!existsSync(full)) return { ok: false, detail: `missing ${rel}` };
  let sql = readFileSync(full, 'utf8');
  if (rel.endsWith('schema.sql')) sql = 'SET check_function_bodies = off;\n' + sql;
  const r = dockerPsql(sql);
  return { ok: r.status === 0, detail: (r.stderr || r.stdout || '').trim().slice(-400) };
}

const steps = [
  ['db_reset', () => spawnSync('npx', ['supabase', 'db', 'reset', '--yes'], { cwd: root, shell: true, encoding: 'utf8' })],
  ['schema_sql', () => {
    const full = join(root, 'schema.sql');
    const sql = 'SET check_function_bodies = off;\n' + readFileSync(full, 'utf8');
    const r1 = dockerPsql(sql, false);
    const r2 = dockerPsql(sql, false);
    return { ok: r2.status === 0 || r1.status === 0, detail: (r2.stderr || '').slice(-200) };
  }],
  ['mig_support', () => applyFile('supabase/migrations/20261010120000_support_and_import_batches.sql')],
  ['mig_tenant_docs', () => applyFile('supabase/migrations/20261017130000_tenant_document_files.sql')],
];

const results = {};
for (const [name, fn] of steps) {
  const out = fn();
  if (name === 'db_reset') {
    results[name] = out.status === 0 ? 'PASS' : `FAIL ${(out.stderr || '').slice(0, 180)}`;
  } else {
    results[name] = out.ok ? 'PASS' : `FAIL ${out.detail}`;
  }
}

const chk = spawnSync(
  'docker',
  ['exec', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A', '-c', "SELECT to_regclass('public.profiles')"],
  { encoding: 'utf8' },
);
results.profiles_table = chk.stdout?.trim() === 'profiles' ? 'PASS' : `FAIL ${chk.stdout}`;

const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}`);
console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
process.exit(failed.length ? 1 : 0);