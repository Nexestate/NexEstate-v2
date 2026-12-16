import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Canonical owner credential path (outside the repository). */
export const OWNER_DEPLOY_ENV_FILE = join(homedir(), '.nexestate', 'deploy', 'supabase.env');

/**
 * Legacy in-repo path — never used as a silent credential source.
 * Kept only so call sites / docs can detect and warn.
 */
export const LEGACY_REPO_DEPLOY_ENV_FILE = join(REPO_ROOT, 'supabase', '.env.deploy.local');

/** @deprecated Use OWNER_DEPLOY_ENV_FILE — alias for owner preflight scripts. */
export const DEPLOY_ENV_FILE = OWNER_DEPLOY_ENV_FILE;

export const DEPLOY_ENV_EXAMPLE = join(REPO_ROOT, 'supabase', '.env.deploy.local.example');

/**
 * Parse SUPABASE_ACCESS_TOKEN from file text.
 * Supports:
 *   - SUPABASE_ACCESS_TOKEN=sbp_…
 *   - SUPABASE_ACCESS_TOKEN="sbp_…" / 'sbp_…'
 *   - raw token line (sbp_… or JWT eyJ…)
 * Never logs values.
 */
export function parseAccessTokenFromText(raw) {
  if (typeof raw !== 'string') return '';
  const text = raw.replace(/^\uFEFF/, '');
  let fromKey = '';
  let fromRawLine = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eq = line.indexOf('=');
    if (eq !== -1) {
      const key = line.slice(0, eq).trim();
      if (key === 'SUPABASE_ACCESS_TOKEN') {
        fromKey = line
          .slice(eq + 1)
          .trim()
          .replace(/^["']|["']$/g, '');
        continue;
      }
    }

    if (!fromRawLine && /^(sbp_|eyJ)[A-Za-z0-9._\-]+$/.test(line)) {
      fromRawLine = line;
    }
  }

  return fromKey || fromRawLine || '';
}

function resolveOwnerEnvPath(baseEnv) {
  const override = (baseEnv.NEXESTATE_OWNER_DEPLOY_ENV_FILE || '').trim();
  return override || OWNER_DEPLOY_ENV_FILE;
}

/**
 * Resolve deployment PAT without reading supabase/.env.deploy.local.
 * Precedence:
 *   1) SUPABASE_ACCESS_TOKEN already in env (e.g. PowerShell-loaded owner file)
 *   2) Owner file at %USERPROFILE%\.nexestate\deploy\supabase.env
 *      (or NEXESTATE_OWNER_DEPLOY_ENV_FILE)
 */
export function resolveDeployAccessToken(baseEnv = process.env) {
  const fromEnv = (baseEnv.SUPABASE_ACCESS_TOKEN || '').trim().replace(/^["']|["']$/g, '');
  if (fromEnv) {
    return { token: fromEnv, source: 'env' };
  }

  const ownerPath = resolveOwnerEnvPath(baseEnv);
  if (!existsSync(ownerPath)) {
    throw new Error(
      `Missing owner credential file: ${ownerPath}\n` +
        'Create it outside the repo with either:\n' +
        '  SUPABASE_ACCESS_TOKEN=sbp_…\n' +
        'or a single raw sbp_… line.\n' +
        'Do not put tokens in supabase/.env.deploy.local (ignored; may be expired).',
    );
  }

  const token = parseAccessTokenFromText(readFileSync(ownerPath, 'utf8'));
  if (!token) {
    throw new Error(
      `SUPABASE_ACCESS_TOKEN missing or empty in ${ownerPath} ` +
        '(expected KEY=value or a raw sbp_/JWT line).',
    );
  }

  return { token, source: 'owner-file', path: ownerPath };
}

/**
 * Returns child-process env for Supabase CLI deploy/backup wrappers.
 * Never logs token values. Never silently overrides a valid env token
 * with a repository-local credential file.
 */
export function buildSupabaseDeployEnv(baseEnv = process.env) {
  const { token, source, path } = resolveDeployAccessToken(baseEnv);
  const env = { ...baseEnv, SUPABASE_ACCESS_TOKEN: token };
  delete env.NEXESTATE_SUPABASE_MCP_TOKEN;
  return {
    env,
    repoRoot: REPO_ROOT,
    tokenSource: source,
    credentialPath: path || null,
    legacyRepoFileIgnored: existsSync(LEGACY_REPO_DEPLOY_ENV_FILE),
  };
}
