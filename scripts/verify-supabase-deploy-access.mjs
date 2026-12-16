#!/usr/bin/env node
/**
 * Smoke-check deployment CLI access (no token output).
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const remote = `--remote=${NEXESTATE_PROJECT_REF}`;

const checks = [
  ['projects', 'list'],
  ['migration', 'list', remote],
  ['functions', 'list', remote],
];

let env;
let repoRoot;
try {
  ({ env, repoRoot } = buildSupabaseDeployEnv());
} catch (err) {
  console.error('FAIL setup:', err instanceof Error ? err.message : String(err));
  process.exit(2);
}

let failed = 0;
for (const args of checks) {
  const label = `supabase ${args.join(' ')}`;
  const result = spawnSync('npx', ['supabase', ...args], {
    cwd: repoRoot,
    env,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
  const ok = result.status === 0;
  console.log(ok ? `PASS ${label}` : `FAIL ${label} (exit ${result.status ?? 1})`);
  if (!ok) {
    failed += 1;
    const errText = (result.stderr || result.stdout || '').trim();
    if (errText) {
      const safe = errText
        .split('\n')
        .filter((l) => !/sbp_[a-z0-9]+/i.test(l))
        .slice(0, 8)
        .join('\n');
      if (safe) console.error(safe);
    }
  }
}

if (failed) {
  console.error(
    `\n${failed} check(s) failed. Fix %USERPROFILE%\\.nexestate\\deploy\\supabase.env (or SUPABASE_ACCESS_TOKEN) / PAT scopes (ynpdtbgmbunntckqmcaf).`,
  );
  process.exit(1);
}

console.log('\nAll deployment CLI checks passed. Safe to run backup and staged migrations.');
process.exit(0);