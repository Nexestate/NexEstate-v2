#!/usr/bin/env node
/** Reports whether Resend secrets exist on NexEstate prod (names only, no values). */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
const { env, repoRoot } = buildSupabaseDeployEnv();
const result = spawnSync('npx', ['supabase', 'secrets', 'list', remote], {
  cwd: repoRoot,
  env,
  stdio: 'pipe',
  encoding: 'utf8',
  shell: true,
  windowsHide: true,
});

if (result.status !== 0) {
  console.error('FAIL secrets list (check deploy token)');
  process.exit(1);
}

const names = (result.stdout || '')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean);
const hasKey = names.some((n) => /RESEND_API_KEY/i.test(n));
const hasFrom = names.some((n) => /RESEND_FROM_EMAIL/i.test(n));
console.log(
  JSON.stringify({
    project_ref: NEXESTATE_PROJECT_REF,
    RESEND_API_KEY: hasKey ? 'present' : 'missing',
    RESEND_FROM_EMAIL: hasFrom ? 'present' : 'missing',
    secret_count: names.length,
  }),
);