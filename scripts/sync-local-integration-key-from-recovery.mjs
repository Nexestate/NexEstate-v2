#!/usr/bin/env node
/**
 * Copy INTEGRATION_CREDENTIALS_KEY from recovery file into supabase/.env.local (local Edge only).
 * Does not print the key. Does not touch remote secrets.
 */
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const RECOVERY = join(homedir(), '.nexestate-secrets', 'integration-credentials-key.recovery');
const envLocal = join(repoRoot, 'supabase', '.env.local');
const envFunctions = join(repoRoot, 'supabase', 'functions', '.env');

if (!existsSync(RECOVERY)) {
  console.error('Recovery file not found. No change.');
  process.exit(1);
}

const line = readFileSync(RECOVERY, 'utf8')
  .trim()
  .split('\n')
  .filter((l) => !l.startsWith('#'))
  .pop();
if (!line || line.length < 40) {
  console.error('Recovery file has no key line. No change.');
  process.exit(1);
}

const entry = `INTEGRATION_CREDENTIALS_KEY=${line}\nINTEGRATION_QA_ALLOW_SYNTHETIC_SAVE=true\n`;

function ensureKeyInFile(path) {
  if (existsSync(path)) {
    const cur = readFileSync(path, 'utf8');
    if (/^INTEGRATION_CREDENTIALS_KEY=/m.test(cur)) return false;
    appendFileSync(path, `\n${entry}`, { mode: 0o600 });
    return true;
  }
  writeFileSync(path, entry, { mode: 0o600 });
  return true;
}

const touchedLocal = ensureKeyInFile(envLocal);
const touchedFn = ensureKeyInFile(envFunctions);
if (!touchedLocal && !touchedFn) {
  console.log('Local env files already contain INTEGRATION_CREDENTIALS_KEY — skip (no overwrite).');
  process.exit(0);
}
console.log(
  `Local Edge env updated:${touchedLocal ? ' .env.local' : ''}${touchedFn ? ' functions/.env' : ''}`,
);
console.log('Restart local stack: npx supabase stop && npx supabase start');