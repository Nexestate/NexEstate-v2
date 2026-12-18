import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEPLOY_ENV_FILE = join(REPO_ROOT, 'supabase', '.env.deploy.local');
export const DEPLOY_ENV_EXAMPLE = join(REPO_ROOT, 'supabase', '.env.deploy.local.example');

/**
 * Returns child-process env: deployment PAT from file, without inheriting MCP/read-only overrides.
 * Never logs token values.
 */
export function buildSupabaseDeployEnv(baseEnv = process.env) {
  if (!existsSync(DEPLOY_ENV_FILE)) {
    const inherited = (baseEnv.SUPABASE_ACCESS_TOKEN ?? '').trim();
    if (!inherited) {
      throw new Error(
        `Missing ${DEPLOY_ENV_FILE}. Copy supabase/.env.deploy.local.example → supabase/.env.deploy.local and set SUPABASE_ACCESS_TOKEN.`,
      );
    }
    const env = { ...baseEnv, SUPABASE_ACCESS_TOKEN: inherited };
    delete env.NEXESTATE_SUPABASE_MCP_TOKEN;
    return { env, repoRoot: REPO_ROOT };
  }

  let token = '';
  const lines = readFileSync(DEPLOY_ENV_FILE, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (key !== 'SUPABASE_ACCESS_TOKEN') continue;
    token = line
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    break;
  }

  if (!token) {
    throw new Error('SUPABASE_ACCESS_TOKEN is empty in supabase/.env.deploy.local');
  }

  const env = { ...baseEnv, SUPABASE_ACCESS_TOKEN: token };
  delete env.NEXESTATE_SUPABASE_MCP_TOKEN;
  return { env, repoRoot: REPO_ROOT };
}