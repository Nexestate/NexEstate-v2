/**
 * Local-only destination guards for NexEstate production backups.
 * Refuses git worktrees, GitHub/public URLs, and third-party upload targets.
 */
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEXESTATE_PROJECT_REF } from './nexestate-project.mjs';

export const BACKUP_ROOT_DIRNAME = 'NexEstate-prod-backups';
export const KEY_ROOT_DIRNAME = 'NexEstate-backup-keys';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const FORBIDDEN_DEST_RE =
  /(^|[\\/])(\.git|github\.com|gist\.github|githubusercontent)([\\/]|$)|^(https?|s3|gs|ftp|ssh):\/\//i;

const FORBIDDEN_FLAGS = new Set([
  '--upload',
  '--github',
  '--gist',
  '--s3',
  '--gcs',
  '--b2',
  '--dropbox',
  '--onedrive',
  '--public',
  '--external',
  '--rclone',
]);

export function defaultBackupRoot() {
  return join(homedir(), BACKUP_ROOT_DIRNAME);
}

export function defaultKeyRoot() {
  return join(homedir(), KEY_ROOT_DIRNAME);
}

export function proposedEncryptedDestination(backupRoot = defaultBackupRoot()) {
  return join(backupRoot, 'encrypted');
}

function normalizeForCompare(p) {
  return resolve(p).replace(/[\\/]+$/, '').toLowerCase();
}

function isInside(child, parent) {
  const c = normalizeForCompare(child);
  const p = normalizeForCompare(parent);
  return c === p || c.startsWith(p + sep.toLowerCase()) || c.startsWith(`${p}\\`) || c.startsWith(`${p}/`);
}

function findGitRoot(startPath) {
  let current = resolve(startPath);
  for (;;) {
    if (existsSync(join(current, '.git'))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function assertApprovedProjectRef(ref = NEXESTATE_PROJECT_REF) {
  if (ref !== NEXESTATE_PROJECT_REF) {
    throw new Error(`Refusing backup op: project ref mismatch (${ref}); expected ${NEXESTATE_PROJECT_REF}`);
  }
  return NEXESTATE_PROJECT_REF;
}

export function refuseExternalUploadArgs(argv = process.argv.slice(2), env = process.env) {
  for (const arg of argv) {
    const flag = arg.split('=')[0];
    if (FORBIDDEN_FLAGS.has(flag)) {
      throw new Error(`Refusing backup op: ${flag} is not allowed. Backups stay local; no GitHub/public/external upload.`);
    }
    if (FORBIDDEN_DEST_RE.test(arg)) {
      throw new Error(`Refusing backup op: destination looks remote or public (${arg}).`);
    }
  }
  const uploadEnvKeys = [
    'BACKUP_UPLOAD_URL',
    'BACKUP_S3_BUCKET',
    'BACKUP_GITHUB_REPO',
    'AWS_S3_BUCKET',
    'RCLONE_REMOTE',
  ];
  for (const key of uploadEnvKeys) {
    if (env[key]?.trim()) {
      throw new Error(`Refusing backup op: ${key} is set. External upload is not approved.`);
    }
  }
}

export function assertLocalBackupDestination(destPath, { label = 'backup destination' } = {}) {
  if (!destPath || typeof destPath !== 'string') {
    throw new Error(`Refusing ${label}: path is required`);
  }
  if (!isAbsolute(destPath) && destPath.includes('://')) {
    throw new Error(`Refusing ${label}: remote URL is not allowed`);
  }
  if (FORBIDDEN_DEST_RE.test(destPath)) {
    throw new Error(`Refusing ${label}: GitHub/public/remote path is not allowed (${destPath})`);
  }

  const resolved = resolve(destPath);
  const gitRoot = findGitRoot(existsSync(resolved) ? resolved : dirname(resolved));
  if (gitRoot) {
    throw new Error(`Refusing ${label}: ${resolved} is inside git worktree ${gitRoot}`);
  }
  if (isInside(resolved, REPO_ROOT)) {
    throw new Error(`Refusing ${label}: ${resolved} is inside the NexEstate repository`);
  }
  if (isInside(resolved, process.cwd()) && findGitRoot(process.cwd())) {
    throw new Error(`Refusing ${label}: ${resolved} is inside the current git workspace`);
  }

  const real = existsSync(resolved) ? realpathSync(resolved) : resolved;
  if (findGitRoot(existsSync(real) ? real : dirname(real))) {
    throw new Error(`Refusing ${label}: resolved path is inside a git worktree`);
  }
  return resolved;
}

export function assertApprovedLocalRoots({ backupRoot, keyRoot } = {}) {
  refuseExternalUploadArgs();
  const backups = assertLocalBackupDestination(backupRoot ?? defaultBackupRoot(), {
    label: 'backup root',
  });
  const keys = assertLocalBackupDestination(keyRoot ?? defaultKeyRoot(), {
    label: 'key root',
  });
  return { backupRoot: backups, keyRoot: keys, projectRef: assertApprovedProjectRef() };
}
