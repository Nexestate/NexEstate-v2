#!/usr/bin/env node
/**
 * Full logical backup via pg_dump (local only). NexEstate ynpdtbgmbunntckqmcaf.
 * Does not print secrets. Not a substitute for verified restore — run verify-backup-bundle.mjs after.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { resolvePgDump } from './lib/pg-bin.mjs';
import { classifyDatabaseUri } from './lib/db-uri.mjs';

const PROJECT_REF = 'ynpdtbgmbunntckqmcaf';

function loadDatabaseUrl() {
  let dbUrl = process.env.NEXESTATE_DATABASE_URL?.trim();
  const envFile = join('supabase', '.env.backup.local');
  if (!dbUrl && existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
      const [key, ...rest] = trimmed.split('=');
      if (key.trim() === 'NEXESTATE_DATABASE_URL') {
        dbUrl = rest.join('=').trim().replace(/^["']|["']$/g, '');
        break;
      }
    }
  }
  return dbUrl;
}

function assertBackupUri(uri) {
  const classified = classifyDatabaseUri(uri);
  if (!classified.ok) {
    console.error(
      '[backup] FAIL: use Direct db.*.supabase.co:5432, or Session pooler aws-0-eu-central-1.pooler.supabase.com:5432. Transaction pooler :6543 is rejected.',
    );
    process.exit(2);
  }
  console.log(`[backup] URI kind: ${classified.kind} (value hidden)`);
}

const pgTool = resolvePgDump();

function runPgDump(uri, args, outPath) {
  const result =
    pgTool?.kind === 'docker'
      ? spawnSync('docker', ['run', '--rm', 'postgres:17', 'pg_dump', uri, ...args], {
          encoding: 'utf8',
          windowsHide: true,
          maxBuffer: 64 * 1024 * 1024,
        })
      : spawnSync(pgTool?.bin ?? 'pg_dump', [uri, ...args, '-f', outPath], {
          encoding: 'utf8',
          shell: pgTool?.kind !== 'local' || pgTool.bin === 'pg_dump',
          windowsHide: true,
        });
  if (result.status !== 0) {
    console.error(`[backup] pg_dump failed -> ${outPath}`);
    if (result.stderr) console.error(String(result.stderr).slice(0, 2000));
    return false;
  }
  if (pgTool?.kind === 'docker') writeFileSync(outPath, result.stdout ?? '', 'utf8');
  return true;
}

function runPsql(uri, sql, outPath) {
  const result =
    pgTool?.kind === 'docker'
      ? spawnSync('docker', ['run', '--rm', 'postgres:17', 'psql', uri, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql], {
          encoding: 'utf8',
          windowsHide: true,
        })
      : spawnSync('psql', [uri, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql], {
          encoding: 'utf8',
          shell: true,
          windowsHide: true,
        });
  if (result.status !== 0) {
    console.error('[backup] psql query failed');
    return false;
  }
  writeFileSync(outPath, result.stdout ?? '', 'utf8');
  return true;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const uri = loadDatabaseUrl();
if (!uri) {
  console.error('[backup] Set NEXESTATE_DATABASE_URL in supabase/.env.backup.local');
  process.exit(2);
}

if (!pgTool) {
  console.error('[backup] PostgreSQL 17 client not found. Docker image postgres:17 is an accepted fallback.');
  process.exit(2);
}
console.log('[backup]', pgTool.version, pgTool.kind);

assertBackupUri(uri);

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const dest = join(homedir(), 'NexEstate-prod-backups', stamp);
mkdirSync(dest, { recursive: true });

const jobs = [
  {
    file: 'roles.sql',
    args: ['--no-owner', '--no-privileges', '--role-only'],
    required: true,
  },
  {
    file: 'schema-public-auth-storage.sql',
    args: ['--schema-only', '--no-owner', '--no-privileges', '-n', 'public', '-n', 'auth', '-n', 'storage'],
    required: true,
  },
  {
    file: 'data-public.sql',
    args: [
      '--data-only',
      '--no-owner',
      '--no-privileges',
      '-n',
      'public',
      '--exclude-table=auth.schema_migrations',
    ],
    required: true,
  },
  {
    file: 'data-auth-users-identities.sql',
    args: ['--data-only', '--no-owner', '--no-privileges', '-n', 'auth', '-t', 'auth.users', '-t', 'auth.identities'],
    required: false,
    note: 'Required for login restore; contains hashed credentials — encrypt backup folder.',
  },
  {
    file: 'data-storage-metadata.sql',
    args: [
      '--data-only',
      '--no-owner',
      '--no-privileges',
      '-n',
      'storage',
      '-t',
      'storage.buckets',
      '-t',
      'storage.objects',
    ],
    required: false,
    note: 'Metadata only — binary objects need separate storage backup.',
  },
];

let ok = true;
const manifest = {
  project_ref: PROJECT_REF,
  created_at: new Date().toISOString(),
  pg_dump_version: pgTool.version,
  connection_mode: 'direct',
  artifacts: [],
  limitations: [
    'Edge Function source/deploy state not in pg_dump — capture edge-functions-list.txt separately.',
    'Storage binary files are NOT included — run storage backup plan after DB verified.',
    'Vault secrets / API keys / SMTP — manage outside git; document in secrets inventory.',
    'Realtime / Auth SMTP / project settings — replicate manually in restore runbook.',
    'Restore must be tested on isolated project; lease count spot-check (29 prod leases) before cutover.',
  ],
};

for (const job of jobs) {
  const out = join(dest, job.file);
  const pass = runPgDump(uri, job.args, out);
  if (!pass && job.required) ok = false;
  if (existsSync(out)) {
    const size = statSync(out).size;
    manifest.artifacts.push({
      file: job.file,
      bytes: size,
      sha256: sha256File(out),
      required: job.required,
      note: job.note ?? null,
      status: pass && size > 0 ? 'ok' : 'fail',
    });
    console.log(pass ? `OK ${job.file} (${size} bytes)` : `FAIL ${job.file}`);
  } else if (job.required) {
    ok = false;
  }
}

const metaQueries = [
  ['postgres-version.txt', 'SELECT version();'],
  ['extensions.txt', "SELECT extname, extversion FROM pg_extension ORDER BY 1;"],
  ['rls-policy-count.txt', "SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','storage');"],
  ['public-lease-count.txt', 'SELECT count(*) FROM public.leases;'],
];

for (const [file, sql] of metaQueries) {
  const out = join(dest, file);
  if (runPsql(uri, sql, out)) {
    manifest.artifacts.push({
      file,
      bytes: statSync(out).size,
      sha256: sha256File(out),
      required: file === 'public-lease-count.txt',
      note: null,
      status: 'ok',
    });
    console.log(`OK ${file}`);
  } else if (file === 'public-lease-count.txt') {
    ok = false;
  }
}

writeFileSync(join(dest, 'MANIFEST.json'), JSON.stringify(manifest, null, 2), 'utf8');
writeFileSync(
  join(dest, 'README-RESTORE.txt'),
  [
    'NexEstate logical backup — restore ONLY on isolated Supabase project or local Postgres.',
    'Order: roles.sql -> schema -> data-public -> data-auth (if present) -> data-storage-metadata.',
    'Then: verify extensions, RLS, functions, lease count, test auth login.',
    'Encrypt: node scripts/production-backup-encrypt-local.mjs <this-folder-name>',
    'Verify: node scripts/backup/verify-backup-bundle.mjs',
  ].join('\n'),
  'utf8',
);

console.log(`\n[backup] Output: ${dest}`);
console.log('[backup] Next: node scripts/backup/verify-backup-bundle.mjs', stamp);
process.exit(ok ? 0 : 1);