#!/usr/bin/env node
/** Ensures INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE is not in prod secrets list. */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';

const { env, repoRoot } = buildSupabaseDeployEnv();
const r = spawnSync('npx', ['supabase', 'secrets', 'list'], {
  cwd: repoRoot,
  env,
  encoding: 'utf8',
  shell: true,
  windowsHide: true,
});
const blob = `${r.stdout ?? ''}${r.stderr ?? ''}`;
if (/INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE/i.test(blob)) {
  console.error('FAIL  QA synthetic save secret must not exist on production');
  process.exit(1);
}
console.log('PASS  no INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE in project secrets');