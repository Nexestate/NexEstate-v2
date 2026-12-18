#!/usr/bin/env node
/**
 * Read-only production Storage inventory + local PLAN json.
 * Does NOT download objects, does NOT upload anywhere, does NOT write to git.
 *
 * Usage:
 *   node scripts/production-storage-backup-plan.mjs
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';
import {
  assertApprovedLocalRoots,
  proposedEncryptedDestination,
  refuseExternalUploadArgs,
} from './lib/backup-destination-guard.mjs';
import { RETENTION_DEFAULTS } from './backup/lib/retention-policy.mjs';

refuseExternalUploadArgs();

const { backupRoot, keyRoot, projectRef } = assertApprovedLocalRoots();
const encryptedDest = proposedEncryptedDestination(backupRoot);
const planDir = join(backupRoot, 'plans');
const logPath = join(backupRoot, 'backup-ops.log');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const planPath = join(planDir, `storage-backup-plan-${stamp}.json`);

function logLine(message) {
  const line = `${new Date().toISOString()} storage-plan ${message}\n`;
  mkdirSync(backupRoot, { recursive: true });
  appendFileSync(logPath, line, 'utf8');
}

function run(cmd, args, { cwd } = {}) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
}

function parseJsonOutput(stdout) {
  const text = String(stdout ?? '').trim();
  const objStart = text.indexOf('{');
  const arrStart = text.indexOf('[');
  let start = -1;
  let end = -1;
  if (arrStart !== -1 && (objStart === -1 || arrStart < objStart)) {
    start = arrStart;
    end = text.lastIndexOf(']');
  } else {
    start = objStart;
    end = text.lastIndexOf('}');
  }
  if (start === -1 || end === -1) {
    throw new Error('CLI output did not contain JSON');
  }
  return JSON.parse(text.slice(start, end + 1));
}

function projectRows(listed) {
  if (Array.isArray(listed)) return listed;
  if (Array.isArray(listed?.projects)) return listed.projects;
  return [];
}

function query(sql) {
  mkdirSync(backupRoot, { recursive: true });
  const sqlFile = join(backupRoot, `.tmp-readonly-query-${process.pid}.sql`);
  writeFileSync(sqlFile, sql, 'utf8');
  try {
    const result = run('npx', [
      'supabase',
      'db',
      'query',
      `--remote=${projectRef}`,
      '--read-only',
      '--output-format',
      'json',
      '--file',
      sqlFile,
    ]);
    if (result.status !== 0) {
      throw new Error(result.stderr || result.stdout || `query failed (${result.status})`);
    }
    const parsed = parseJsonOutput(result.stdout);
    return parsed.rows ?? [];
  } finally {
    try {
      unlinkSync(sqlFile);
    } catch {
      /* ignore */
    }
  }
}

try {
  const projects = run('npx', ['supabase', 'projects', 'list', '-o', 'json']);
  if (projects.status !== 0) {
    throw new Error(projects.stderr || 'supabase projects list failed');
  }
  const listed = parseJsonOutput(projects.stdout);
  const match = projectRows(listed).find((p) => p.ref === NEXESTATE_PROJECT_REF || p.id === NEXESTATE_PROJECT_REF);
  if (!match) {
    throw new Error(`Approved project ${NEXESTATE_PROJECT_REF} not found in supabase projects list`);
  }
  if (match.organization_id && match.organization_id !== 'vibfmfmvkhypcwxfxulx') {
    throw new Error(`Organization mismatch: ${match.organization_id}`);
  }

  const identity = query(
    "select current_user as db_user, current_database() as db, (select rolbypassrls from pg_roles where rolname = current_user) as bypassrls;",
  )[0];

  const buckets = query(`
    select
      b.id as bucket_id,
      b.name,
      b.public,
      b.file_size_limit,
      count(o.id)::bigint as object_count,
      coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0)::bigint as total_bytes
    from storage.buckets b
    left join storage.objects o on o.bucket_id = b.id
    group by b.id, b.name, b.public, b.file_size_limit
    order by b.name;
  `);

  const totals = query(`
    select
      (select count(*)::bigint from storage.buckets) as bucket_count,
      (select count(*)::bigint from storage.objects) as object_count,
      (select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0)::bigint from storage.objects) as total_bytes;
  `)[0];

  mkdirSync(backupRoot, { recursive: true });
  mkdirSync(planDir, { recursive: true });
  mkdirSync(encryptedDest, { recursive: true });

  let disk = null;
  try {
    const st = statfsSync(backupRoot);
    disk = {
      free_bytes: Number(st.bavail) * Number(st.bsize),
      total_bytes: Number(st.blocks) * Number(st.bsize),
    };
  } catch {
    disk = { note: 'statfs unavailable' };
  }

  const plan = {
    generated_at: new Date().toISOString(),
    project: {
      ref: NEXESTATE_PROJECT_REF,
      name: match.name ?? "Nexestate's Project",
      organization_id: match.organization_id ?? 'vibfmfmvkhypcwxfxulx',
      region: match.region ?? null,
    },
    query: {
      mode: 'read-only',
      db_user: identity?.db_user ?? null,
      bypassrls: identity?.bypassrls ?? null,
      downloaded_object_contents: false,
      listed_object_names: false,
    },
    inventory: {
      buckets,
      totals,
    },
    destination: {
      backup_root: backupRoot,
      encrypted_destination: encryptedDest,
      key_root_proposed: keyRoot,
      outside_git: true,
      disk,
    },
    encryption: {
      preferred: 'age (if installed later by owner)',
      implemented_now: 'AES-256-GCM (NXBK1 envelope, scrypt) via scripts/production-backup-encrypt-local.mjs',
      openssl_fallback: 'openssl enc -aes-256-gcm (owner machine; key stored outside git)',
      key_storage: `${keyRoot} or owner vault — never Git, never GitHub Actions secrets for upload`,
      passphrase_env: 'BACKUP_PASSPHRASE',
    },
    retention: {
      ...RETENTION_DEFAULTS,
      notes: 'daily 7 / weekly 4 / monthly 6 — prune only local copies after owner approval',
    },
    schedule_recommendation: {
      logical_dump: 'daily 02:30 Asia/Jerusalem',
      manifest_and_verify: 'immediately after each dump',
      isolated_restore_drill: 'weekly on local supabase_db_nexestate-v2 only',
      storage_object_copy: 'blocked until explicit owner approval',
    },
    failure_alert: {
      local_log: logPath,
      in_app_notification: 'optional later via held WP-D backup.failed hook; not enabled now',
    },
    refusals: {
      github_upload: true,
      public_upload: true,
      external_object_storage_upload: true,
      production_storage_download: true,
      pitr_purchase: true,
    },
    owner_approval_required_before: [
      'Copying real Storage object bytes from production',
      'Creating/storing a production BACKUP_PASSPHRASE outside this planning step',
      'Any off-site or cloud destination',
      'PITR or paid backup add-ons',
    ],
  };

  writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
  logLine(`PASS wrote ${planPath} buckets=${totals?.bucket_count ?? buckets.length} objects=${totals?.object_count ?? '?'}`);
  console.log(`Project: ${match.name} (${NEXESTATE_PROJECT_REF})`);
  console.log(`Buckets: ${totals?.bucket_count ?? buckets.length}`);
  console.log(`Objects: ${totals?.object_count ?? 0}`);
  console.log(`Bytes: ${totals?.total_bytes ?? 0}`);
  console.log(`Plan: ${planPath}`);
  console.log('No Storage object contents were downloaded.');
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  try {
    logLine(`FAIL ${message}`);
  } catch {
    /* ignore log failure */
  }
  console.error(message);
  process.exit(1);
}
