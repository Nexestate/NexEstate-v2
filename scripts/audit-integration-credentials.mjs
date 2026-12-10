#!/usr/bin/env node
/**
 * Read-only audit: credential storage format counts (no secret values).
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const useProd = process.argv.includes('--prod');

import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const sqlFile = join(fileURLToPath(new URL('.', import.meta.url)), 'sql', 'integration-credentials-audit.sql');

const { env, repoRoot } = buildSupabaseDeployEnv();
const remoteArgs = useProd
  ? [`--remote=${NEXESTATE_PROJECT_REF}`, '--yes', '--read-only', '-f', sqlFile]
  : ['-f', sqlFile];
const r = spawnSync('npx', ['supabase', 'db', 'query', ...remoteArgs], {
  cwd: repoRoot,
  env: useProd ? { ...env, SUPABASE_YES: '1' } : env,
  encoding: 'utf8',
  shell: true,
  windowsHide: true,
});
if (r.status !== 0) {
  console.error('Audit query failed. Run against local DB or use dashboard SQL editor.');
  console.error(r.stderr?.slice(0, 500));
  process.exit(1);
}
console.log(`Integration credentials audit (${useProd ? 'prod' : 'local'}, counts only):`);
const raw = (r.stdout || '').trim();
try {
  const parsed = JSON.parse(raw);
  const rows = parsed.rows ?? [];
  if (rows.length === 0) {
    console.log('(no connection rows — table empty or all filtered)');
  } else {
    for (const row of rows) console.log(`${row.format ?? row[0]}: ${row.cnt ?? row[1]}`);
  }
} catch {
  console.log(raw || '(no output)');
}
console.log(
  '\nIf legacy_plaintext_risk > 0: rotate via Edge (disconnect + save with encryption) per tenant — do not export values.',
);