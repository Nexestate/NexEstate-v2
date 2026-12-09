#!/usr/bin/env node
/**
 * Apply one SQL migration file to production + mark version in history.
 * Usage: node scripts/production-apply-sql.mjs <version> <path-to.sql>
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const version = process.argv[2];
const sqlPath = process.argv[3];

if (!version || !/^\d{14}$/.test(version)) {
  console.error('Usage: node scripts/production-apply-sql.mjs <14-digit-version> <sql-file>');
  process.exit(1);
}
if (!sqlPath || !existsSync(resolve(sqlPath))) {
  console.error('SQL file not found:', sqlPath);
  process.exit(1);
}

const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
let { env, repoRoot } = buildSupabaseDeployEnv();
env = { ...env, SUPABASE_YES: '1' };
const file = resolve(sqlPath);

console.log(`Applying migration ${version} from ${file}`);

const query = spawnSync(
  'npx',
  ['supabase', 'db', 'query', remote, '--yes', '-f', file],
  { cwd: repoRoot, env, stdio: 'inherit', shell: true, windowsHide: true },
);
if (query.status !== 0) {
  console.error('FAIL db query');
  process.exit(query.status ?? 1);
}

const repair = spawnSync(
  'npx',
  ['supabase', 'migration', 'repair', remote, '--status', 'applied', version, '--yes'],
  { cwd: repoRoot, env, stdio: 'inherit', shell: true, windowsHide: true },
);
if (repair.status !== 0) {
  console.error('FAIL migration repair — DB may have changed; check Dashboard');
  process.exit(repair.status ?? 1);
}

console.log(`PASS migration ${version}`);