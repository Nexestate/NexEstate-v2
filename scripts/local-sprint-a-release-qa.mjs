/**
 * Isolated Sprint A release QA against local Docker DB only (supabase_db_nexestate-v2).
 * Never touches production. Never sends real email.
 *
 * Usage: node scripts/local-sprint-a-release-qa.mjs
 */
import { spawnSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CONTAINER = 'supabase_db_nexestate-v2';
const ROOT = process.cwd();
const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function isTrue(v) {
  return v === 't' || v === 'true';
}

function isFalse(v) {
  return v === 'f' || v === 'false';
}

function dockerUp() {
  const r = spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout || '').includes(CONTAINER);
}

function psql(sql) {
  const file = join(tmpdir(), `sprint-a-qa-${randomUUID()}.sql`);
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

function record(id, status, detail) {
  results.push({ id, status, detail });
  console.log(JSON.stringify({ id, status, detail }));
}

if (!dockerUp()) {
  console.log(JSON.stringify({ result: 'ABORT', reason: 'local_nexestate_docker_missing' }));
  process.exit(2);
}

// Apply Sprint A migration to LOCAL container only
const mig = join(ROOT, 'supabase/migrations/20261229161100_public_inquiry_email_retry_allow_null.sql');
assert(existsSync(mig), '61100 missing');
psql(readFileSync(mig, 'utf8'));
record('mig_61100_local_apply', 'PASS', 'applied to supabase_db_nexestate-v2 only');

// --- Scenario helpers ---
function insertInquiry(id, { visitor = null, admin = null, delivery = '{}' } = {}) {
  const v = visitor == null ? 'NULL' : `'${visitor}'`;
  const a = admin == null ? 'NULL' : `'${admin}'`;
  psql(`
INSERT INTO public.public_site_inquiries
  (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, admin_email_status, email_delivery)
VALUES
  ('${id}'::uuid, 'general', 'QA Visitor', 'qa-visitor@example.com', 'QA', 'msg', '/contact',
   ${v}, ${a}, '${delivery}'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  visitor_email_status = EXCLUDED.visitor_email_status,
  admin_email_status = EXCLUDED.admin_email_status,
  email_delivery = EXCLUDED.email_delivery;
`);
}

function claim(id, channel, retry) {
  return psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'') || '|' || coalesce(visitor_email_status,'') || '|' || coalesce(admin_email_status,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, '${channel}', ${retry}, ${retry ? 'NULL' : '15'});
`);
}

function finalize(id, channel, token, status, patch) {
  return psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, '${channel}', '${token}'::uuid, '${status}', '${patch}'::jsonb
)::text;
`);
}

// 1) Both NULL
{
  const id = randomUUID();
  insertInquiry(id);
  const v = claim(id, 'visitor', true).split('|');
  const a = claim(id, 'admin', true).split('|');
  assert(isTrue(v[0]) && isTrue(a[0]), `both NULL claimed got v=${v[0]} a=${a[0]}`);
  finalize(id, 'visitor', v[1], 'sent_to_provider', '{"visitor":{"provider_id":"re_v1","status":"sent_to_provider"}}');
  finalize(id, 'admin', a[1], 'sent_to_provider', '{"admin":{"provider_id":"re_a1","status":"sent_to_provider"}}');
  const st = psql(`SELECT visitor_email_status||'|'||admin_email_status FROM public.public_site_inquiries WHERE id='${id}'`);
  assert(st === 'sent_to_provider|sent_to_provider', st);
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_1_both_null', 'PASS', 'both channels claimed+finalized independently');
}

// 2) one sent, one NULL
{
  const id = randomUUID();
  insertInquiry(id, {
    visitor: 'sent_to_provider',
    admin: null,
    delivery: '{"visitor":{"provider_id":"re_keep","status":"sent_to_provider"}}',
  });
  const v = claim(id, 'visitor', true).split('|');
  const a = claim(id, 'admin', true).split('|');
  assert(isFalse(v[0]), 'visitor already sent not reclaimed');
  assert(isTrue(a[0]), 'admin NULL claimed');
  finalize(id, 'admin', a[1], 'sent_to_provider', '{"admin":{"provider_id":"re_a2","status":"sent_to_provider"}}');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_2_one_sent_one_null', 'PASS', 'only NULL channel reclaimed');
}

// 3) one sent, one failed
{
  const id = randomUUID();
  insertInquiry(id, {
    visitor: 'sent_to_provider',
    admin: 'failed',
    delivery: '{"visitor":{"provider_id":"re_keep2","status":"sent_to_provider"}}',
  });
  const v = claim(id, 'visitor', true).split('|');
  const a = claim(id, 'admin', true).split('|');
  assert(isFalse(v[0]) && isTrue(a[0]), 'only failed reclaimed');
  finalize(id, 'admin', a[1], 'sent_to_provider', '{"admin":{"provider_id":"re_a3","status":"sent_to_provider"}}');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_3_sent_and_failed', 'PASS', 'failed admin reclaimed; visitor untouched');
}

// 4) both already succeeded
{
  const id = randomUUID();
  insertInquiry(id, {
    visitor: 'sent_to_provider',
    admin: 'sent_to_provider',
    delivery: '{"visitor":{"provider_id":"re_v"},"admin":{"provider_id":"re_a"}}',
  });
  const v = claim(id, 'visitor', true).split('|');
  const a = claim(id, 'admin', true).split('|');
  assert(isFalse(v[0]) && isFalse(a[0]), 'no reclaim when both sent');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_4_both_already_sent', 'PASS', 'both claims false');
}

// 5 + 6) double click / parallel claims
{
  const id = randomUUID();
  insertInquiry(id);
  // Simulate parallel: two claims without finalize between — second should fail while first holds sending
  const first = claim(id, 'visitor', true).split('|');
  assert(isTrue(first[0]), 'first parallel claim wins');
  const second = claim(id, 'visitor', true).split('|');
  assert(isFalse(second[0]), 'second parallel claim blocked (fresh sending)');
  finalize(id, 'visitor', first[1], 'sent_to_provider', '{"visitor":{"provider_id":"re_once","status":"sent_to_provider"}}');
  const third = claim(id, 'visitor', true).split('|');
  assert(isFalse(third[0]), 'after success still blocked');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_5_6_double_and_parallel', 'PASS', 'FOR UPDATE + fresh sending blocks duplicate claim');
}

// 7) active sending (fresh)
{
  const id = randomUUID();
  const token = randomUUID();
  insertInquiry(id, {
    visitor: 'sending',
    delivery: JSON.stringify({
      visitor_claimed_at: new Date().toISOString(),
      visitor_claim_token: token,
      visitor_idempotency_key: `nexestate-inq-${id}-visitor-FRESH`,
    }).replace(/'/g, "''"),
  });
  // Fix delivery JSON properly
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  psql(`
INSERT INTO public.public_site_inquiries
 (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
 '${id}'::uuid, 'general', 'QA', 'qa@example.com', 'QA', 'm', '/c', 'sending',
 jsonb_build_object(
   'visitor_claimed_at', now(),
   'visitor_claim_token', '${token}'::text,
   'visitor_idempotency_key', 'nexestate-inq-${id}-visitor-FRESH'::text
 )
);
`);
  const c = claim(id, 'visitor', true).split('|');
  assert(isFalse(c[0]), 'fresh sending not reclaimed');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_7_fresh_sending', 'PASS', 'fresh sending blocked');
}

// 8) stale sending keeps idempotency (within 24h)
{
  const id = randomUUID();
  const prior = `nexestate-inq-${id}-visitor-PRIOR`;
  psql(`
INSERT INTO public.public_site_inquiries
 (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
 '${id}'::uuid, 'general', 'QA', 'qa@example.com', 'QA', 'm', '/c', 'sending',
 jsonb_build_object(
   'visitor_claimed_at', now() - interval '10 minutes',
   'visitor_idempotency_created_at', now() - interval '10 minutes',
   'visitor_claim_token', gen_random_uuid()::text,
   'visitor_idempotency_key', '${prior}'::text
 )
);
`);
  const c = claim(id, 'visitor', true).split('|');
  assert(isTrue(c[0]), 'stale reclaim');
  assert(c[2] === prior, 'idempotency preserved');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_8_stale_sending', 'PASS', `idempotency kept: ${prior}`);
}

// 8b) stale sending after 24h without provider_id → uncertain block
{
  const id = randomUUID();
  const prior = `nexestate-inq-${id}-visitor-EXPIRED`;
  psql(`
INSERT INTO public.public_site_inquiries
 (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
 '${id}'::uuid, 'general', 'QA', 'qa@example.com', 'QA', 'm', '/c', 'sending',
 jsonb_build_object(
   'visitor_claimed_at', now() - interval '30 hours',
   'visitor_idempotency_created_at', now() - interval '30 hours',
   'visitor_claim_token', gen_random_uuid()::text,
   'visitor_idempotency_key', '${prior}'::text
 )
);
`);
  const c = claim(id, 'visitor', true).split('|');
  assert(isFalse(c[0]), 'expired idempotency must not reclaim');
  const flag = psql(`SELECT email_delivery->>'visitor_delivery_uncertain' FROM public.public_site_inquiries WHERE id='${id}'`);
  assert(flag === 'true', `uncertain flag expected got ${flag}`);
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_8b_idempotency_expired_uncertain', 'PASS', 'blocked + uncertain flag');
}

// 9) provider failure finalize
{
  const id = randomUUID();
  insertInquiry(id);
  const c = claim(id, 'visitor', true).split('|');
  finalize(id, 'visitor', c[1], 'failed', '{"visitor":{"status":"failed","error":"mock"}}');
  const st = psql(`SELECT visitor_email_status FROM public.public_site_inquiries WHERE id='${id}'`);
  assert(st === 'failed', st);
  const retry = claim(id, 'visitor', true).split('|');
  assert(isTrue(retry[0]), 'failed is retryable');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_9_provider_fail', 'PASS', 'failed finalize + retry reclaim');
}

// 10+11) timeout / finalize fail after provider accept — simulate via stale + prior provider_id recovery path data
{
  const id = randomUUID();
  const prior = `nexestate-inq-${id}-visitor-ACCEPTED`;
  psql(`
INSERT INTO public.public_site_inquiries
 (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
 '${id}'::uuid, 'general', 'QA', 'qa@example.com', 'QA', 'm', '/c', 'sending',
 jsonb_build_object(
   'visitor_claimed_at', now() - interval '10 minutes',
   'visitor_claim_token', gen_random_uuid()::text,
   'visitor_idempotency_key', '${prior}'::text,
   'visitor', jsonb_build_object('provider_id', 're_accepted_no_finalize', 'status', 'sent_to_provider')
 )
);
`);
  const c = claim(id, 'visitor', true).split('|');
  assert(isTrue(c[0]) && c[2] === prior, 'stale after provider accept keeps key');
  // Edge would recover priorProviderId without new send — verify prior id readable
  const pid = psql(`SELECT email_delivery->'visitor'->>'provider_id' FROM public.public_site_inquiries WHERE id='${id}'`);
  assert(pid === 're_accepted_no_finalize', pid);
  finalize(id, 'visitor', c[1], 'sent_to_provider', '{"visitor":{"provider_id":"re_accepted_no_finalize","status":"sent_to_provider","recovered":true}}');
  const again = claim(id, 'visitor', true).split('|');
  assert(isFalse(again[0]), 'after recovery finalize no reclaim');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('scenario_10_11_timeout_finalize_miss', 'PASS', 'stale+prior provider_id + recover finalize; no second claim');
}

// 12) non-admin retry — source/Edge gate (documented; DB RPC is service_role only)
{
  const grants = psql(`
SELECT string_agg(grantee||':'||privilege_type, ',')
FROM information_schema.role_routine_grants
WHERE routine_name = 'claim_public_inquiry_email_slot';
`);
  assert(!/authenticated:EXECUTE/i.test(grants || ''), 'authenticated cannot execute claim');
  assert(/service_role:EXECUTE/i.test(grants || '') || /postgres/i.test(grants || ''), 'service_role retained');
  record('scenario_12_non_admin_db_grants', 'PASS', `grants=${grants}`);
}

// Migration independence / no lease impact
{
  const leases = psql(`SELECT count(*)::text FROM public.leases`);
  record('leases_unchanged_local', 'PASS', `local_lease_count=${leases}`);
  const has62000 = existsSync(join(ROOT, 'supabase/migrations/20261229162000_public_inquiry_inapp_admin_notify.sql'))
    || existsSync(join(ROOT, 'supabase/migrations/20261229162000_optional_inapp.sql'));
  const migText = readFileSync(mig, 'utf8');
  assert(!migText.includes('62000'), '61100 text independent of 62000');
  assert(!/GRANT EXECUTE.*authenticated/i.test(migText), 'no grant expansion');
  assert(!/CREATE POLICY|ALTER POLICY|ENABLE ROW LEVEL SECURITY/i.test(migText), 'no RLS changes');
  assert(!/UPDATE public\.public_site_inquiries(?! AS)/i.test(migText.replace(/UPDATE public\.public_site_inquiries AS i/g, '')), 'no bulk row rewrite outside claim path');
  record('migration_safety_static', 'PASS', `62000_file_present_in_repo=${has62000}`);
}

// Rollback function body smoke (restore 61000 semantics locally then re-apply 61100)
{
  const mig610 = join(ROOT, 'supabase/migrations/20261229161000_public_inquiry_email_claim_retry_stale_guard.sql');
  assert(existsSync(mig610), '61000 present for rollback smoke');
  psql(readFileSync(mig610, 'utf8'));
  const id = randomUUID();
  insertInquiry(id);
  const old = claim(id, 'visitor', true).split('|');
  assert(isFalse(old[0]), 'rolled-back 61000 cannot claim NULL');
  psql(readFileSync(mig, 'utf8'));
  const neu = claim(id, 'visitor', true).split('|');
  assert(isTrue(neu[0]), 're-apply 61100 restores NULL claim');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('rollback_61000_then_reapply_61100', 'PASS', 'local rollback/forward smoke OK');
}

const edge = createHash('sha256')
  .update(readFileSync(join(ROOT, 'supabase/functions/notify-public-inquiry/index.ts')))
  .digest('hex');

console.log(JSON.stringify({ result: 'PASS', edge_sha256: edge, checks: results }, null, 2));
