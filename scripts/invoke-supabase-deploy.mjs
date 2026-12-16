#!/usr/bin/env node
/**
 * Run Supabase CLI against production using the owner credential loader
 * (%USERPROFILE%\.nexestate\deploy\supabase.env or inherited SUPABASE_ACCESS_TOKEN).
 * Does not print or log token values. Does not read supabase/.env.deploy.local.
 *
 * Usage: node scripts/invoke-supabase-deploy.mjs migration list --linked
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/invoke-supabase-deploy.mjs <supabase-cli-args...>');
  process.exit(1);
}

let env;
let repoRoot;
try {
  ({ env, repoRoot } = buildSupabaseDeployEnv());
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
}

const result = spawnSync('npx', ['supabase', ...args], {
  cwd: repoRoot,
  env,
  stdio: 'inherit',
  shell: true,
  windowsHide: true,
});

process.exit(result.status ?? 1);