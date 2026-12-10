#!/usr/bin/env node
/**
 * Verify INTEGRATION_CREDENTIALS_KEY exists on linked project (digest only, never the value).
 */
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const { env, repoRoot } = buildSupabaseDeployEnv();
const r = spawnSync('npx', ['supabase', 'secrets', 'list'], {
  cwd: repoRoot,
  env,
  encoding: 'utf8',
  shell: true,
  windowsHide: true,
});

let ok = false;
try {
  const parsed = JSON.parse(r.stdout || '');
  const hit = (parsed.secrets ?? []).find((s) => s.name === 'INTEGRATION_CREDENTIALS_KEY');
  if (hit?.updated_at) {
    console.log(`PASS  INTEGRATION_CREDENTIALS_KEY present on ${NEXESTATE_PROJECT_REF}`);
    console.log(`      updated_at=${hit.updated_at} (digest only in CLI output)`);
    ok = true;
  }
} catch {
  if (/INTEGRATION_CREDENTIALS_KEY/i.test(r.stdout || '')) {
    console.log(`PASS  INTEGRATION_CREDENTIALS_KEY listed on ${NEXESTATE_PROJECT_REF}`);
    ok = true;
  }
}

if (!ok) {
  console.error('FAIL  secret not found in secrets list');
  process.exit(1);
}