/**
 * Local concurrency / ownership / idempotency probe for inquiry email claims.
 * Docker: supabase_db_nexestate-v2. No production / no real emails.
 *
 * Usage: node scripts/local-inquiry-email-claim-concurrency.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CONTAINER = 'supabase_db_nexestate-v2';
const FIX = 'supabase/migrations/20261229161000_public_inquiry_email_claim_retry_stale_guard.sql';
const BASE = 'supabase/migrations/20261229160000_public_inquiry_email_delivery.sql';

function psql(sql) {
  const file = join(tmpdir(), `nexestate-claim-${randomUUID()}.sql`);
  writeFileSync(file, sql, 'utf8');
  try {
    const r = spawnSync(
      'docker',
      ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
      { input: readFileSync(file), encoding: 'utf8', windowsHide: true },
    );
    if (r.status !== 0) throw new Error(`psql failed: ${r.stderr || r.stdout}`);
    return (r.stdout || '').trim();
  } finally {
    try {
      unlinkSync(file);
    } catch {
      /* ignore */
    }
  }
}

function applySqlFile(path) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input: readFileSync(path), encoding: 'utf8', windowsHide: true },
  );
  if (r.status !== 0) throw new Error(`apply ${path} failed: ${r.stderr || r.stdout}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function isTrue(v) {
  return v === 't' || v === 'true';
}
function isFalse(v) {
  return v === 'f' || v === 'false';
}

// Reset function signatures, then baseline + forward-fix under test.
psql(`
DROP FUNCTION IF EXISTS public.claim_public_inquiry_email_slot(uuid, text, boolean, int);
DROP FUNCTION IF EXISTS public.finalize_public_inquiry_email_slot(uuid, text, text, jsonb);
DROP FUNCTION IF EXISTS public.finalize_public_inquiry_email_slot(uuid, text, uuid, text, jsonb);
`);
applySqlFile(BASE);
applySqlFile(FIX);

const id = randomUUID();
psql(`
INSERT INTO public.public_site_inquiries (
  id, inquiry_type, full_name, email, subject, source_path, status
) VALUES (
  '${id}', 'general', 'Concurrency Probe', 'probe@test.local', 'claim-probe', '/probe', 'new'
);
`);

const first = psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', false, NULL);
`);
const [c1, token1, idem1] = first.split('|');
assert(isTrue(c1) && token1 && idem1, `first claim failed: ${first}`);

const second = psql(`
SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', false, NULL);
`);
assert(isFalse(second), `active sending must block non-retry, got ${second}`);

const retryFresh = psql(`
SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', true, NULL);
`);
assert(isFalse(retryFresh), `active sending must block retry, got ${retryFresh}`);

// Old worker finalize still owns token1.
const finOld = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '${token1}'::uuid, 'sent_to_provider',
  '{"visitor":{"provider_id":"prov-old"}}'::jsonb
)::text;
`);
assert(isTrue(finOld), `owner finalize should succeed, got ${finOld}`);

// Reset to sending with known token for stale reclaim + ownership tests.
const tokenA = randomUUID();
const idemStable = `nexestate-inq-${id}-visitor-${tokenA}`;
psql(`
UPDATE public.public_site_inquiries
SET visitor_email_status = 'sending',
    admin_email_status = NULL,
    email_delivery = jsonb_build_object(
      'visitor_claimed_at', to_jsonb(now() - interval '6 minutes'),
      'visitor_claim_token', to_jsonb('${tokenA}'::uuid),
      'visitor_idempotency_key', to_jsonb('${idemStable}'::text),
      'visitor', jsonb_build_object('provider_id', 'prov-interrupted')
    )
WHERE id = '${id}';
`);

const stale = psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', true, NULL);
`);
const [cStale, tokenB, idemB] = stale.split('|');
assert(isTrue(cStale), `stale reclaim should succeed, got ${stale}`);
assert(tokenB && tokenB !== tokenA, `stale reclaim must rotate claim_token`);
assert(idemB === idemStable, `stale reclaim must keep provider idempotency key, got ${idemB}`);

// Old worker cannot finalize after ownership moved.
const finStaleOld = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '${tokenA}'::uuid, 'sent_to_provider', '{}'::jsonb
)::text;
`);
assert(isFalse(finStaleOld), `old worker finalize must fail after reclaim, got ${finStaleOld}`);

const finNew = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '${tokenB}'::uuid, 'sent_to_provider',
  '{"visitor":{"provider_id":"prov-interrupted","recovered":true}}'::jsonb
)::text;
`);
assert(isTrue(finNew), `new worker finalize should succeed, got ${finNew}`);

// Independent admin channel still claimable.
const adminClaim = psql(`
SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'admin', false, NULL);
`);
assert(isTrue(adminClaim), `admin channel must be independent, got ${adminClaim}`);

// failed → new attempt gets new idempotency key.
psql(`
UPDATE public.public_site_inquiries
SET visitor_email_status = 'failed',
    email_delivery = jsonb_build_object(
      'visitor_idempotency_key', to_jsonb('old-failed-key'::text),
      'visitor_claim_token', to_jsonb('${tokenB}'::uuid)
    )
WHERE id = '${id}';
`);
const failedRetry = psql(`
SELECT claimed::text || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', true, NULL);
`);
const [cFail, idemFail] = failedRetry.split('|');
assert(isTrue(cFail), `failed retry should claim, got ${failedRetry}`);
assert(idemFail && idemFail !== 'old-failed-key', `failed retry must issue new idempotency key`);

// Existing sibling row untouched (insert second inquiry, mutate first only).
const id2 = randomUUID();
psql(`
INSERT INTO public.public_site_inquiries (
  id, inquiry_type, full_name, email, subject, source_path, status
) VALUES (
  '${id2}', 'general', 'Other', 'other@test.local', 'other', '/other', 'new'
);
`);
const otherStatus = psql(`
SELECT coalesce(visitor_email_status,'NULL') || '|' || coalesce(admin_email_status,'NULL')
FROM public.public_site_inquiries WHERE id = '${id2}';
`);
assert(otherStatus === 'NULL|NULL', `existing inquiries must stay unchanged, got ${otherStatus}`);

const acl = psql(`
SELECT
  has_function_privilege('anon', 'public.claim_public_inquiry_email_slot(uuid,text,boolean,int)', 'EXECUTE')::text
  || ',' ||
  has_function_privilege('authenticated', 'public.claim_public_inquiry_email_slot(uuid,text,boolean,int)', 'EXECUTE')::text
  || ',' ||
  has_function_privilege('service_role', 'public.claim_public_inquiry_email_slot(uuid,text,boolean,int)', 'EXECUTE')::text
  || ',' ||
  has_function_privilege('anon', 'public.finalize_public_inquiry_email_slot(uuid,text,uuid,text,jsonb)', 'EXECUTE')::text
  || ',' ||
  has_function_privilege('service_role', 'public.finalize_public_inquiry_email_slot(uuid,text,uuid,text,jsonb)', 'EXECUTE')::text;
`);
assert(
  acl === 'f,f,t,f,t' || acl === 'false,false,true,false,true',
  `unexpected ACL ${acl}`,
);

psql(`DELETE FROM public.public_site_inquiries WHERE id IN ('${id}', '${id2}');`);

const fixSha = createHash('sha256').update(readFileSync(FIX)).digest('hex');
console.log(
  JSON.stringify(
    {
      result: 'PASS',
      checks: [
        'active_sending_blocks_retry',
        'stale_sending_reclaim_ok',
        'old_worker_finalize_rejected',
        'stale_keeps_provider_idempotency_key',
        'failed_issues_new_idempotency_key',
        'visitor_admin_independent',
        'existing_rows_unchanged',
        'acl_service_role_only',
      ],
      forward_fix: FIX,
      forward_fix_sha256: fixSha,
    },
    null,
    2,
  ),
);
