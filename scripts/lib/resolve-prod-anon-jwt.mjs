import { spawnSync } from 'node:child_process';
import { buildSupabaseDeployEnv } from './load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './nexestate-project.mjs';

/** Legacy JWT anon key for REST probes (never log the return value). */
export function resolveProdAnonJwt() {
  const candidates = [
    process.env.NEXESTATE_ANON_JWT,
    process.env.NEXESTATE_ANON_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
  ].filter(Boolean);
  for (const k of candidates) {
    if (String(k).startsWith('eyJ')) return String(k);
  }

  let env;
  let repoRoot;
  try {
    ({ env, repoRoot } = buildSupabaseDeployEnv());
  } catch {
    return candidates[0] || '';
  }

  const r = spawnSync(
    'npx',
    ['supabase', 'projects', 'api-keys', `--remote=${NEXESTATE_PROJECT_REF}`, '-o', 'json'],
    { cwd: repoRoot, env, encoding: 'utf8', shell: true, windowsHide: true },
  );
  if (r.status !== 0) return candidates[0] || '';

  try {
    const raw = r.stdout.trim();
    const jsonStart = raw.indexOf('[');
    const jsonText = jsonStart >= 0 ? raw.slice(jsonStart) : raw;
    const rows = JSON.parse(jsonText);
    const list = Array.isArray(rows) ? rows : [];
    const anon =
      list.find((row) => row.name === 'anon' || row.type === 'anon') ||
      list.find((row) => typeof row.api_key === 'string' && row.api_key.startsWith('eyJ'));
    return anon?.api_key || candidates[0] || '';
  } catch {
    return candidates[0] || '';
  }
}