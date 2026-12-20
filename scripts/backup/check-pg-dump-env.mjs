/**
 * Verifies pg_dump availability and that NEXESTATE_DATABASE_URL is set locally.
 * Never prints connection strings or passwords.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

const pg = spawnSync('pg_dump', ['--version'], { encoding: 'utf8' });
const hasPg = pg.status === 0;

console.log('[backup-check] pg_dump:', hasPg ? pg.stdout.trim() : 'NOT FOUND (install PostgreSQL client)');
console.log('[backup-check] NEXESTATE_DATABASE_URL:', dbUrl ? 'set (value hidden)' : 'MISSING');
console.log('[backup-check] env file:', existsSync(envFile) ? envFile : 'optional file not found');

if (!hasPg || !dbUrl) {
  process.exitCode = 1;
  console.log('[backup-check] Fix the items above, then run pg_dump per docs/BACKUP_DASHBOARD_STEP_BY_STEP_HE.md');
} else {
  console.log('[backup-check] OK — ready for manual pg_dump (do not commit .env.backup.local)');
}