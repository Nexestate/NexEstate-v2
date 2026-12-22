/**
 * Verifies pg_dump availability and that NEXESTATE_DATABASE_URL is set locally.
 * Never prints connection strings or passwords.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const envFile = resolve('supabase', '.env.backup.local');
let dbUrl = process.env.NEXESTATE_DATABASE_URL?.trim();

if (!dbUrl && existsSync(envFile)) {
  const raw = readFileSync(envFile, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const [key, ...rest] = trimmed.split('=');
    if (key.trim() === 'NEXESTATE_DATABASE_URL') {
      dbUrl = rest.join('=').trim();
      break;
    }
  }
}

function findPgDumpOnWindows() {
  const roots = ['C:\\Program Files\\PostgreSQL', 'C:\\Program Files (x86)\\PostgreSQL'];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const ver of readdirSync(root)) {
      const candidate = join(root, ver, 'bin', 'pg_dump.exe');
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function runPgDump(bin) {
  return spawnSync(bin, ['--version'], { encoding: 'utf8' });
}

let pgBin = 'pg_dump';
let pg = runPgDump(pgBin);
if (pg.status !== 0 && process.platform === 'win32') {
  const found = findPgDumpOnWindows();
  if (found) {
    pgBin = found;
    pg = runPgDump(pgBin);
  }
}
let hasPg = pg.status === 0;
if (!hasPg) {
  const docker = spawnSync('docker', ['run', '--rm', 'postgres:17', 'pg_dump', '--version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (docker.status === 0) {
    hasPg = true;
    pg = docker;
    pgBin = 'docker postgres:17';
  }
}

function uriHints(url) {
  if (!url) return { ok: false, hints: ['missing'] };
  const hints = [];
  try {
    const u = new URL(url.replace(/^postgres:/, 'postgresql:'));
    if (u.port === '6543' || u.hostname.includes('pooler')) {
      hints.push('pooler-detected-use-direct-5432');
    }
    if (u.port === '5432' || !u.port) hints.push('direct-or-default-port');
    if (u.protocol.startsWith('postgres')) hints.push('scheme-ok');
  } catch {
    hints.push('parse-failed');
  }
  return { ok: !hints.includes('pooler-detected-use-direct-5432') && !hints.includes('parse-failed'), hints };
}

const uri = uriHints(dbUrl);

console.log('[backup-check] pg_dump:', hasPg ? `${pg.stdout.trim()} (${pgBin})` : 'NOT FOUND');
if (!hasPg && process.platform === 'win32') {
  console.log('[backup-check] install: winget install PostgreSQL.PostgreSQL  (then open a new terminal)');
}
console.log('[backup-check] NEXESTATE_DATABASE_URL:', dbUrl ? 'set (value hidden)' : 'MISSING');
if (dbUrl) console.log('[backup-check] URI hints:', uri.hints.join(', '));
console.log('[backup-check] env file:', existsSync(envFile) ? envFile : 'optional file not found');

if (!hasPg || !dbUrl || !uri.ok) {
  process.exitCode = 1;
  console.log('[backup-check] Fix the items above, then: node scripts/backup/run-full-logical-backup.mjs');
} else {
  console.log('[backup-check] OK — ready for manual full backup (do not commit .env.backup.local)');
}