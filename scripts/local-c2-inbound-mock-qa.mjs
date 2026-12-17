#!/usr/bin/env node
/**
 * C2 inbound — local mock QA (no production calls).
 *
 * What it does:
 *   - Runs vitest on `src/lib/supportInbound` (signature, replay, loop, sender,
 *     unmatched routing, HTML sanitize, ingress ordering).
 *   - Does not deploy Edge, touch Supabase `ynpdtbgmbunntckqmcaf`, or set Secrets.
 *
 * Usage:
 *   node scripts/local-c2-inbound-mock-qa.mjs
 *   npm test -- src/lib/supportInbound
 *
 * Optional HTTP smoke (local `supabase functions serve` only):
 *   See `scripts/local-c2-inbound-edge-http.mjs`
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function runVitest() {
  const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'src/lib/supportInbound'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

console.log('=== C2 inbound mock QA (local only) ===');
console.log('Target: vitest src/lib/supportInbound — no prod Supabase / no Edge deploy');
runVitest();
console.log('C2 inbound mock QA: vitest src/lib/supportInbound — OK');
console.log('Optional: node scripts/local-c2-inbound-edge-http.mjs (requires local functions serve)');
console.log('=== done ===');