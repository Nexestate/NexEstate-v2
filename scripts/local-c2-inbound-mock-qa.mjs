#!/usr/bin/env node
/**
 * C2 inbound DEV QA — runs vitest for webhook signature + thread/loop helpers.
 * Does not hit production (ynpdtbgmbunntckqmcaf) or deploy Edge.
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
runVitest();
console.log('C2 inbound mock QA: vitest src/lib/supportInbound — OK');
console.log('=== done ===');