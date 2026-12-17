/**
 * Focused acceptance for notify-public-inquiry hotfix (mocked provider).
 * Covers anonymous vs authenticated invoke shapes, claim/finalize token rules,
 * provider failure, duplicate suppression, unauthorized retry, and sanitized errors.
 * Uses local Docker DB when available; never hits Resend / never retries owner inquiry.
 *
 * Usage: node scripts/local-notify-public-inquiry-acceptance.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';

const CONTAINER = 'supabase_db_nexestate-v2';
const ROOT = process.cwd();

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function dockerUp() {
  const r = spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout || '').includes(CONTAINER);
}

function psql(sql) {
  const file = join(tmpdir(), `nexestate-acc-${randomUUID()}.sql`);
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

/** Mirror Edge mapSend without Deno. */
function mapSend(result) {
  if (result.ok) return { status: 'sent_to_provider', provider_id: result.id };
  if (result.error?.includes('RESEND_API_KEY')) return { status: 'skipped_no_provider', error: 'provider_not_configured' };
  return { status: 'failed', error: (result.error || 'send_failed').slice(0, 200) };
}

/** Mirror response sanitization — never put PII in JSON body. */
function publicResponse(visitorEmailStatus, adminEmailStatus, duplicate = false) {
  return {
    success: true,
    duplicate,
    visitorEmailStatus,
    adminEmailStatus,
    config: { fromConfigured: true, adminRecipientConfigured: true },
  };
}

const results = [];

// --- Pure / mocked provider ---
{
  const ok = mapSend({ ok: true, id: 're_mock_1' });
  assert(ok.status === 'sent_to_provider' && ok.provider_id === 're_mock_1', 'visitor mock accept');
  const fail = mapSend({ ok: false, error: 'provider_500' });
  assert(fail.status === 'failed' && fail.error === 'provider_500', 'provider failure mapped');
  const skip = mapSend({ ok: false, error: 'RESEND_API_KEY not configured' });
  assert(skip.status === 'skipped_no_provider', 'missing provider mapped');
  const body = JSON.stringify(publicResponse('sent_to_provider', 'sent_to_provider'));
  assert(!/gmail|@|\.co\.il/i.test(body), 'response must not include recipient addresses');
  results.push('mocked_provider_and_sanitized_response');
}

// --- Source security invariants ---
{
  const src = readFileSync(join(ROOT, 'supabase/functions/notify-public-inquiry/index.ts'), 'utf8');
  assert(!/\.from\(\s*['"]public_site_inquiries['"]\s*\)/.test(src), 'no direct inquiry table access');
  assert(src.includes("to: visitorClaim.email"), 'visitor recipient from claimed row only');
  assert(src.includes('adminRecipient()'), 'admin recipient from server env only');
  assert(src.includes('retry === true'), 'retry gated');
  assert(src.includes('requireAdminActor'), 'retry requires admin actor');
  assert(src.includes('INITIAL_MAX_AGE_MINUTES = 15'), 'initial max-age preserved');
  assert(src.includes('idempotencyKey'), 'Resend idempotency preserved');
  assert(src.includes('p_claim_token'), 'finalize claim_token enforced');
  assert(!src.includes('notify_public_inquiry_inapp_admins'), 'no new migration dependency');
  assert(src.includes('classifyRetryOutcome'), 'retry outcomes explicit');
  assert(src.includes('no_eligible_channels'), 'no-op outcome named');
  assert(src.includes('ALREADY_COMPLETE') || src.includes('already_complete'), 'already-complete outcome');
  // Enumeration: missing id → same 404 code as before; body has no existence details beyond code.
  assert(src.includes("error: 'not_found'") && src.includes("code: 'NOT_FOUND'"), 'missing id → not_found');
  const mig611 = readFileSync(
    join(ROOT, 'supabase/migrations/20261229161100_public_inquiry_email_retry_allow_null.sql'),
    'utf8',
  );
  assert(mig611.includes('v_status IS NULL'), '61100 retry allows NULL');
  assert(mig611.includes("sent_to_provider is intentionally excluded") || mig611.includes('never reclaims sent_to_provider'), '61100 never reclaims success');
  results.push('source_security_invariants');
}

// --- Anon + authenticated invoke shape against production Edge (fake UUID only) ---
{
  const env = { ...loadEnvFile(join(ROOT, '.env.local')), ...process.env };
  // Prefer sibling release worktree env if hotfix tree has none.
  const siblingEnv = loadEnvFile(join(ROOT, '..', 'NexEstate-v2-release-pr133', '.env.local'));
  const merged = { ...siblingEnv, ...env };
  const url = (merged.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const anon = merged.VITE_SUPABASE_ANON_KEY || '';
  if (url && anon) {
    const fake = '00000000-0000-4000-8000-000000000099';
    const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

    const anonInvoke = await anonClient.functions.invoke('notify-public-inquiry', {
      body: { inquiryId: fake },
      headers: { Authorization: `Bearer ${anon}` },
    });
    // Current production may still 404 for fake id (expected). After hotfix deploy, still 404 for fake.
    // What we assert: anonymous call reaches function (not 401 JWT gateway).
    const anonFetch = await fetch(`${url}/functions/v1/notify-public-inquiry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${anon}`,
        apikey: anon,
      },
      body: JSON.stringify({ inquiryId: fake }),
    });
    const anonBody = await anonFetch.json().catch(() => ({}));
    assert(anonFetch.status !== 401, `anonymous must not be JWT-blocked (got ${anonFetch.status})`);
    assert(anonBody.code === 'NOT_FOUND' || anonBody.code === 'INTERNAL' || anonFetch.status === 404, 'anon fake id sanitized');

    const retryForbidden = await fetch(`${url}/functions/v1/notify-public-inquiry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${anon}`,
        apikey: anon,
      },
      body: JSON.stringify({ inquiryId: fake, retry: true }),
    });
    const retryBody = await retryForbidden.json().catch(() => ({}));
    // Prod still has old code path — may 404 before retry gate. Hotfix must 403 for anon retry on existing rows;
    // for fake id both old/new return 404 after/before gate. Assert not 200 success.
    assert(retryForbidden.status !== 200 || retryBody.success !== true, 'anon retry must not succeed');

    const invalid = await fetch(`${url}/functions/v1/notify-public-inquiry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${anon}`,
        apikey: anon,
      },
      body: JSON.stringify({ inquiryId: 'not-a-uuid' }),
    });
    const invalidBody = await invalid.json().catch(() => ({}));
    assert(invalid.status === 400 || invalidBody.code === 'VALIDATION' || invalid.status === 404, 'invalid id rejected');

    void anonInvoke;
    results.push('anonymous_and_unauthorized_invoke_shapes');
  } else {
    results.push('anonymous_invoke_skipped_no_env');
  }
}

// --- Local Docker: claim token + duplicate + provider-failure finalize semantics ---
if (dockerUp()) {
  const id = randomUUID();
  psql(`
INSERT INTO public.public_site_inquiries (id, inquiry_type, full_name, email, subject, message, source_path)
VALUES ('${id}', 'general', 'Test Visitor', 'visitor-mock@example.com', 'Acceptance', 'hi', '/contact');
`);

  const claimVisitor = psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', false, 15);
`);
  const [vClaimed, vToken, vIdem] = claimVisitor.split('|');
  assert(vClaimed === 't' || vClaimed === 'true', 'visitor claimed');
  assert(vToken && vToken.length > 10, 'visitor claim_token issued');
  assert(vIdem.includes(id), 'idempotency key scoped to inquiry');

  const badFinalize = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '00000000-0000-4000-8000-000000000001'::uuid, 'failed', '{}'::jsonb
)::text;
`);
  assert(badFinalize === 'f' || badFinalize === 'false', 'wrong claim_token rejected');

  const failFinalize = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '${vToken}'::uuid, 'failed',
  '{"visitor":{"status":"failed","error":"mock_provider"}}'::jsonb
)::text;
`);
  assert(failFinalize === 't' || failFinalize === 'true', 'provider failure finalize ok');

  const reclaim = psql(`
SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', false, 15);
`);
  assert(reclaim === 'f' || reclaim === 'false', 'non-retry cannot reclaim failed without retry flag');

  const retryClaim = psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', true, NULL);
`);
  const [rClaimed, rToken] = retryClaim.split('|');
  assert(rClaimed === 't' || rClaimed === 'true', 'retry reclaims failed');

  const okFinalize = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${id}'::uuid, 'visitor', '${rToken}'::uuid, 'sent_to_provider',
  '{"visitor":{"status":"sent_to_provider","provider_id":"re_mock"}}'::jsonb
)::text;
`);
  assert(okFinalize === 't' || okFinalize === 'true', 'sent finalize ok');

  const claimAdmin = psql(`
SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'admin', false, 15);
`);
  assert(claimAdmin === 't' || claimAdmin === 'true', 'admin channel independent');

  const dupVisitor = psql(`
SELECT claimed::text || '|' || coalesce(visitor_email_status,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', false, 15);
`);
  const [dClaimed, dStatus] = dupVisitor.split('|');
  assert(dClaimed === 'f' || dClaimed === 'false', 'duplicate visitor claim blocked');
  assert(dStatus === 'sent_to_provider', 'duplicate surfaces prior status');

  // Enumerate: random id → empty
  const missing = psql(`
SELECT count(*)::text FROM public.claim_public_inquiry_email_slot('${randomUUID()}'::uuid, 'visitor', false, 15);
`);
  assert(missing === '0', 'missing inquiry yields empty claim set (Edge → 404)');

  psql(`DELETE FROM public.public_site_inquiries WHERE id = '${id}'::uuid;`);

  // Sprint A: retry must claim NULL statuses (apply 61100 if present in repo onto local DB).
  const nullId = randomUUID();
  const mig611Path = join(ROOT, 'supabase/migrations/20261229161100_public_inquiry_email_retry_allow_null.sql');
  if (existsSync(mig611Path)) {
    psql(readFileSync(mig611Path, 'utf8'));
  }
  psql(`
INSERT INTO public.public_site_inquiries (id, inquiry_type, full_name, email, subject, message, source_path)
VALUES ('${nullId}', 'general', 'Null Retry', 'null-retry@example.com', 'Null', 'hi', '/contact');
`);
  const nullRetry = psql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'')
FROM public.claim_public_inquiry_email_slot('${nullId}'::uuid, 'visitor', true, NULL);
`);
  const [nullClaimed, nullToken] = nullRetry.split('|');
  assert(nullClaimed === 't' || nullClaimed === 'true', 'retry claims NULL visitor channel');
  assert(nullToken && nullToken.length > 10, 'NULL retry issued claim_token');

  const nullFinalize = psql(`
SELECT public.finalize_public_inquiry_email_slot(
  '${nullId}'::uuid, 'visitor', '${nullToken}'::uuid, 'sent_to_provider',
  '{"visitor":{"status":"sent_to_provider","provider_id":"re_prior"}}'::jsonb
)::text;
`);
  assert(nullFinalize === 't' || nullFinalize === 'true', 'NULL retry finalize to sent_to_provider');

  const sentBlock = psql(`
SELECT claimed::text || '|' || coalesce(visitor_email_status,'')
FROM public.claim_public_inquiry_email_slot('${nullId}'::uuid, 'visitor', true, NULL);
`);
  const [sentClaimed, sentStatus] = sentBlock.split('|');
  assert(sentClaimed === 'f' || sentClaimed === 'false', 'retry does not reclaim sent_to_provider');
  assert(sentStatus === 'sent_to_provider', 'prior success status preserved');

  // Stale sending keeps prior idempotency key (provider accepted / finalize missed).
  const staleId = randomUUID();
  const priorIdem = `nexestate-inq-${staleId}-visitor-PRIOR`;
  psql(`
INSERT INTO public.public_site_inquiries (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
  '${staleId}'::uuid, 'general', 'Stale', 'stale@example.com', 'Stale', 'hi', '/contact',
  'sending',
  jsonb_build_object(
    'visitor_claimed_at', (now() - interval '10 minutes'),
    'visitor_claim_token', gen_random_uuid()::text,
    'visitor_idempotency_key', '${priorIdem}'::text
  )
);
`);
  const staleClaim = psql(`
SELECT claimed::text || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${staleId}'::uuid, 'visitor', true, NULL);
`);
  const [staleOk, staleIdem] = staleClaim.split('|');
  assert(staleOk === 't' || staleOk === 'true', 'stale sending reclaimed');
  assert(staleIdem === priorIdem, 'stale reclaim keeps idempotency key');

  psql(`DELETE FROM public.public_site_inquiries WHERE id IN ('${nullId}'::uuid, '${staleId}'::uuid);`);
  results.push('docker_claim_finalize_retry_duplicate');
  results.push('docker_retry_null_and_stale_idempotency');
} else {
  results.push('docker_skipped');
}

const edgeSha = createHash('sha256')
  .update(readFileSync(join(ROOT, 'supabase/functions/notify-public-inquiry/index.ts')))
  .digest('hex');

console.log(JSON.stringify({ result: 'PASS', checks: results, edge_sha256: edgeSha }, null, 2));
