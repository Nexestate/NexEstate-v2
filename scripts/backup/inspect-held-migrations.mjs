#!/usr/bin/env node
/**
 * Read-only inspection of held Storage/tenant migrations.
 * Does not connect to production and does not apply SQL.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const files = [
  'supabase/migrations-held/20261219130000_storage_policy_helper_held.sql',
  'supabase/migrations-held/20261219140000_tenant_auth_uid_only_held.sql',
];

let failed = false;
for (const rel of files) {
  const text = readFileSync(resolve(rel), 'utf8');
  const held = /HELD/.test(text);
  const target = text.includes('ynpdtbgmbunntckqmcaf');
  const emailMatch = /email\s*=/.test(text) && rel.includes('tenant_auth');
  console.log(
    JSON.stringify({
      file: rel,
      held,
      namesTargetProject: target,
      tenantMigrationAvoidsEmailMatch: rel.includes('tenant_auth') ? !emailMatch : null,
      bytes: text.length,
    }),
  );
  if (!held || !target || emailMatch) failed = true;
}

if (failed) {
  console.error('Held migration inspection failed.');
  process.exit(1);
}
