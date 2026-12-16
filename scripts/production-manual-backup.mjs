#!/usr/bin/env node
/**
 * Manual production backup to a folder OUTSIDE git (user profile).
 * Requires owner credential file or SUPABASE_ACCESS_TOKEN in env. Never prints tokens.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const remote = `--remote=${NEXESTATE_PROJECT_REF}`;

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupRoot = join(homedir(), 'NexEstate-prod-backups', stamp);

function runSupabase(env, repoRoot, args, { capture = false } = {}) {
  const result = spawnSync('npx', ['supabase', ...args], {
    cwd: repoRoot,
    env,
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
  return result;
}

let env;
let repoRoot;
try {
  ({ env, repoRoot } = buildSupabaseDeployEnv());
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
}

mkdirSync(backupRoot, { recursive: true });
writeFileSync(
  join(backupRoot, 'README.txt'),
  [
    'NexEstate production backup',
    'Project: ynpdtbgmbunntckqmcaf',
    `Created: ${new Date().toISOString()}`,
    'Do not commit this folder to git.',
    'Local restore test: apply schema + data to nexestate-v2 local stack only.',
  ].join('\n'),
  'utf8',
);

console.log(`Backup directory: ${backupRoot}\n`);

let ok = true;

const dumps = [
  ['schema', ['db', 'dump', remote, '-s', 'public,auth,storage', '-f', join(backupRoot, 'schema-public-auth-storage.sql')]],
  ['roles', ['db', 'dump', remote, '--role-only', '-f', join(backupRoot, 'roles.sql')]],
  ['data-public', ['db', 'dump', remote, '--data-only', '--use-copy', '-s', 'public', '-f', join(backupRoot, 'data-public.sql')]],
];

for (const [name, args] of dumps) {
  const result = runSupabase(env, repoRoot, args);
  if (result.status === 0) console.log(`PASS ${name}`);
  else {
    console.error(`FAIL ${name} (exit ${result.status ?? 1})`);
    ok = false;
  }
}

const migList = runSupabase(env, repoRoot, ['migration', 'list', remote, '-o', 'json'], { capture: true });
if (migList.status === 0) {
  writeFileSync(join(backupRoot, 'migration-list.json'), migList.stdout ?? '', 'utf8');
  console.log('PASS migration-list');
} else {
  const q = 'SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;';
  const query = runSupabase(
    env,
    repoRoot,
    ['db', 'query', remote, '--read-only', q],
    { capture: true },
  );
  if (query.status === 0) {
    writeFileSync(join(backupRoot, 'migration-history.txt'), query.stdout ?? '', 'utf8');
    console.log('PASS migration-history (db query)');
  } else {
    console.error('WARN migration metadata — see migration-list.json or Dashboard');
    ok = false;
  }
}

const fnList = runSupabase(env, repoRoot, ['functions', 'list', remote], { capture: true });
if (fnList.status === 0) {
  writeFileSync(join(backupRoot, 'edge-functions-list.txt'), fnList.stdout ?? '', 'utf8');
  console.log('PASS edge-functions-list');
} else {
  console.error('WARN edge-functions-list');
}

writeFileSync(
  join(backupRoot, 'storage-note.txt'),
  [
    'Storage files are not in SQL dumps.',
    'Document bucket inventory in Dashboard → Storage before major deploys.',
  ].join('\n'),
  'utf8',
);

console.log(ok ? '\nBackup finished.' : '\nBackup finished with errors — do not migrate until fixed.');
process.exit(ok ? 0 : 1);