#!/usr/bin/env node
/**
 * One-time: set INTEGRATION_CREDENTIALS_KEY on ynpdtbgmbunntckqmcaf if missing.
 * Writes recovery copy outside repo. Never logs the key.
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';

const RECOVERY_DIR = join(homedir(), '.nexestate-secrets');
const RECOVERY_FILE = join(RECOVERY_DIR, 'integration-credentials-key.recovery');

function secretSetFailed(result) {
  if (result.status !== 0) return true;
  const blob = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return /SecretsSetUnexpectedStatusError|edge_functions_secrets_write|"_tag":"Error"/i.test(blob);
}

const { env, repoRoot } = buildSupabaseDeployEnv();
const list = spawnSync('npx', ['supabase', 'secrets', 'list'], {
  cwd: repoRoot,
  env,
  encoding: 'utf8',
  shell: true,
  windowsHide: true,
});
const out = list.stdout || '';
if (/INTEGRATION_CREDENTIALS_KEY/i.test(out)) {
  console.log('INTEGRATION_CREDENTIALS_KEY already configured on linked project — no change.');
  process.exit(0);
}

const keyB64 = randomBytes(32).toString('base64');
mkdirSync(RECOVERY_DIR, { recursive: true });
if (!existsSync(RECOVERY_FILE)) {
  writeFileSync(
    RECOVERY_FILE,
    `# NexEstate integration encryption key — store in password manager; do not commit.\n# Created: ${new Date().toISOString()}\n${keyB64}\n`,
    { mode: 0o600 },
  );
  console.log(`Recovery copy written (not printed): ${RECOVERY_FILE}`);
} else {
  const existing = readFileSync(RECOVERY_FILE, 'utf8').trim().split('\n').pop();
  if (existing && existing.length >= 40) {
    const envFileExisting = join(RECOVERY_DIR, '.tmp-integration-secret.env');
    writeFileSync(envFileExisting, `INTEGRATION_CREDENTIALS_KEY=${existing}\n`, { mode: 0o600 });
    const applied = spawnSync('npx', ['supabase', 'secrets', 'set', '--env-file', envFileExisting], {
      cwd: repoRoot,
      env,
      encoding: 'utf8',
      shell: true,
      windowsHide: true,
    });
    try {
      unlinkSync(envFileExisting);
    } catch {
      /* ignore */
    }
    if (secretSetFailed(applied)) {
      console.error(
        'Could not set secret (token needs edge_functions_secrets_write). Recovery file unchanged.',
      );
      console.error('Set INTEGRATION_CREDENTIALS_KEY in Supabase Dashboard → Edge secrets, then redeploy save-integration-connection.');
      process.exit(1);
    }
    console.log('Applied key from existing recovery file to Supabase (value not shown).');
    process.exit(0);
  }
}

const envFile = join(RECOVERY_DIR, '.tmp-integration-secret.env');
writeFileSync(envFile, `INTEGRATION_CREDENTIALS_KEY=${keyB64}\n`, { mode: 0o600 });
const set = spawnSync('npx', ['supabase', 'secrets', 'set', '--env-file', envFile], {
  cwd: repoRoot,
  env,
  stdio: 'pipe',
  shell: true,
  windowsHide: true,
});
try {
  unlinkSync(envFile);
} catch {
  /* ignore */
}
if (secretSetFailed(set)) {
  console.error('Failed to set secret. Key remains in recovery file only.');
  console.error('Grant edge_functions_secrets_write or paste key via Dashboard → Project Settings → Edge Function Secrets.');
  process.exit(1);
}
console.log('INTEGRATION_CREDENTIALS_KEY set on ynpdtbgmbunntckqmcaf. Value not logged.');