#!/usr/bin/env node
/**
 * Verify latest (or given) backup folder has non-empty artifacts.
 */
import { existsSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const root = join(homedir(), 'NexEstate-prod-backups');
const arg = process.argv[2];
const dir = arg ? join(root, arg) : (() => {
  if (!existsSync(root)) throw new Error('No backups folder');
  const dirs = readdirSync(root).sort().reverse();
  if (!dirs[0]) throw new Error('No backup runs');
  return join(root, dirs[0]);
})();

const required = [
  'schema-public-auth-storage.sql',
  'roles.sql',
  'data-public.sql',
  'edge-functions-list.txt',
];

let ok = true;
for (const name of required) {
  const p = join(dir, name);
  if (!existsSync(p) || statSync(p).size < 32) {
    console.error(`FAIL missing or tiny: ${name}`);
    ok = false;
  } else {
    console.log(`PASS ${name} (${statSync(p).size} bytes)`);
  }
}

console.log(ok ? `\nBackup OK: ${dir}` : `\nBackup incomplete: ${dir}`);
process.exit(ok ? 0 : 1);