#!/usr/bin/env node
/**
 * Read-only audit — property-images + properties.images refs (production).
 * Usage: node scripts/audit-property-images-readonly.mjs
 * Requires: supabase/.env.deploy.local + linked project ynpdtbgmbunntckqmcaf
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSupabaseDeployEnv } from './lib/load-supabase-deploy-env.mjs';
import { NEXESTATE_PROJECT_REF } from './lib/nexestate-project.mjs';

const SQL = `
SELECT bucket_id AS kind,
  CASE
    WHEN (storage.foldername(name))[1] = 'published' THEN 'published_prefix'
    WHEN name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' THEN 'uuid_folder_legacy'
    ELSE 'other_path'
  END AS path_class,
  COUNT(*)::int AS object_count
FROM storage.objects
WHERE bucket_id IN ('property-images', 'property-media-private')
GROUP BY 1, 2
ORDER BY 1, 2
`.trim();

const SQL_REFS = `
SELECT
  COUNT(*)::int AS rows_with_images,
  COUNT(*) FILTER (WHERE images::text LIKE '%nexestate-private:%')::int AS private_refs,
  COUNT(*) FILTER (WHERE images::text LIKE '%published/%')::int AS published_refs,
  COUNT(*) FILTER (WHERE images::text LIKE '%property-images%' AND images::text NOT LIKE '%published/%')::int AS legacy_public_urls
FROM properties
WHERE images IS NOT NULL AND images::text NOT IN ('null', '[]', '')
`.trim();

function main() {
  if (NEXESTATE_PROJECT_REF !== 'ynpdtbgmbunntckqmcaf') {
    console.error('Wrong project ref');
    process.exit(1);
  }
  const { env, repoRoot } = buildSupabaseDeployEnv();
  const remote = `--remote=${NEXESTATE_PROJECT_REF}`;
  const run = (sql, label) => {
    const tmp = join(repoRoot, 'supabase', `.tmp-audit-${label}.sql`);
    writeFileSync(tmp, sql, 'utf8');
    const q = spawnSync('npx', ['supabase', 'db', 'query', remote, '--yes', '-f', tmp], {
      cwd: repoRoot,
      env: { ...env, SUPABASE_YES: '1' },
      encoding: 'utf8',
      shell: true,
    });
    console.log(`--- ${label} ---`);
    console.log(q.stdout || '');
    if (q.status !== 0) {
      if (q.stderr) console.error(q.stderr);
      return false;
    }
    return true;
  };
  const ok = run(SQL, 'storage-objects') && run(SQL_REFS, 'properties-refs');
  process.exit(ok ? 0 : 1);
}

main();