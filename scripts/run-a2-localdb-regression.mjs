#!/usr/bin/env node
/**
 * Consolidated Checkpoint A2 localDB specs. Exits 2 if Docker/Supabase unavailable (environment, not app).
 */
import { spawnSync } from 'node:child_process';

const SPECS = [
  'e2e-localdb/property-ownership-guard.spec.ts',
  'e2e-localdb/notify-share-authorization.spec.ts',
  'e2e-localdb/property-share-forgery.spec.ts',
  'e2e-localdb/invite-no-global-role.spec.ts',
  'e2e-localdb/signing-context-separation.spec.ts',
  'e2e-localdb/signing-wizard-mobile.spec.ts',
  'e2e-localdb/property-mobile-nav.spec.ts',
];

const docker = spawnSync('docker', ['ps'], { encoding: 'utf8' });
if (docker.status !== 0) {
  console.error('ENV_BLOCKED: Docker daemon not ready');
  process.exit(2);
}

const status = spawnSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', shell: true });
let api = '';
try {
  api = JSON.parse(status.stdout || '{}').API_URL || '';
} catch {
  /* ignore */
}
if (!/127\.0\.0\.1|localhost/.test(api)) {
  console.error('ENV_BLOCKED: run `npx supabase start` first');
  process.exit(2);
}

const args = ['playwright', 'test', '-c', 'playwright.localdb.config.ts', ...SPECS];
const run = spawnSync('npx', args, { encoding: 'utf8', shell: true, stdio: 'inherit' });
process.exit(run.status ?? 1);