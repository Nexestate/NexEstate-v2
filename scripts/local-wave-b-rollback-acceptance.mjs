#!/usr/bin/env node
/**
 * Local-only acceptance for Option B corrective migration (no production access).
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { assertLocalSupabaseTarget, sha256FileHex } from './lib/sql-target-guard.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const HELD_ROLLBACK = join(root, 'supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql');
const PROD_HELPERS = join(root, 'docs/incidents/PRODUCTION_SQL_AS_APPLIED_20261229100000.sql');
const PROD_INVITE = join(root, 'docs/incidents/PRODUCTION_SQL_AS_APPLIED_INVITE_BODY.sql');
const FORWARD_V2 = join(root, 'supabase/migrations/20261229120000_wave_b_plus_invite_notify_v2.sql');

assertLocalSupabaseTarget({ apiUrl: 'http://127.0.0.1:54421', label: 'wave-b-rollback-acceptance' });

function dockerPsql(sql, stop = true) {
  const args = ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres'];
  if (stop) args.push('-v', 'ON_ERROR_STOP=1');
  return spawnSync('docker', args, { input: sql, encoding: 'utf8' });
}

function assertOk(label, r) {
  if (r.status !== 0) {
    console.error(`FAIL ${label}\n`, r.stderr || r.stdout);
    process.exit(1);
  }
  console.log(`PASS ${label}`);
}

const rollbackSha = sha256FileHex(HELD_ROLLBACK);
console.log('Corrective migration file:', HELD_ROLLBACK);
console.log('SHA-256:', rollbackSha);
console.log('Production approval token would be: ynpdtbgmbunntckqmcaf:20261229110000:' + rollbackSha);

assertOk(
  'enum repro — agency_invite is invalid on production-like enum',
  dockerPsql(`
DO $r$
BEGIN
  DROP TYPE IF EXISTS _incident_enum_repro CASCADE;
  CREATE TYPE _incident_enum_repro AS ENUM ('info','system');
  PERFORM 'agency_invite'::_incident_enum_repro;
  RAISE EXCEPTION 'expected failure';
EXCEPTION WHEN invalid_text_representation THEN NULL;
END $r$;
`),
);

assertOk(
  'notification insert agency_invite fails when column uses notification_type',
  dockerPsql(`
DO $n$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
    CREATE TYPE notification_type AS ENUM ('info','warning','alert','task','lease','payment','system');
  END IF;
  BEGIN
    INSERT INTO notifications (user_id, type, title, message, severity)
    SELECT id, 'agency_invite', 't', 'm', 'info' FROM profiles LIMIT 1;
    RAISE EXCEPTION 'expected invalid enum';
  EXCEPTION WHEN invalid_text_representation THEN NULL;
  END;
END $n$;
`, false),
);

assertOk('apply prod-applied RPCs', dockerPsql(readFileSync(PROD_HELPERS, 'utf8') + readFileSync(PROD_INVITE, 'utf8')));

const srcCheck = dockerPsql(`SELECT prosrc LIKE '%agency_invite%' AS broken FROM pg_proc WHERE proname = 'invite_agency_member';`);
if (!/t/.test(srcCheck.stdout || '')) {
  console.error('FAIL broken invite body not loaded');
  process.exit(1);
}
console.log('PASS prod-applied invite references agency_invite');

assertOk(
  'functional — prod RPC invite fails without persisting rows',
  spawnSync('node', [join(root, 'scripts/local-wave-b-rollback-functional.mjs'), 'broken'], {
    encoding: 'utf8',
    cwd: root,
  }),
);

assertOk('apply corrective rollback', dockerPsql(readFileSync(HELD_ROLLBACK, 'utf8')));

const rolled2 = dockerPsql(`SELECT prosrc LIKE '%agency_invite%' AS broken FROM pg_proc WHERE proname = 'invite_agency_member';`);
if (!/f/.test(rolled2.stdout || '')) {
  console.error('FAIL rollback still contains agency_invite');
  process.exit(1);
}

assertOk(
  'functional — invite and accept after rollback',
  spawnSync('node', [join(root, 'scripts/local-wave-b-rollback-functional.mjs'), 'restored'], {
    encoding: 'utf8',
    cwd: root,
  }),
);

const fnExists = dockerPsql(`SELECT count(*) FROM pg_proc WHERE proname = 'internal_enqueue_user_notification';`);
if (!/0/.test((fnExists.stdout || '').trim())) {
  console.error('FAIL internal_enqueue still present');
  process.exit(1);
}
console.log('PASS internal_enqueue dropped');

assertOk('restore local Wave B+ v2 forward RPCs', dockerPsql(readFileSync(FORWARD_V2, 'utf8')));
console.log('\nDone. Run wave-b-plus-agency-membership E2E to confirm invites.');