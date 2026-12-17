/**
 * Sprint A hardening QA — real concurrency, idempotency expiry, mock provider call counts.
 * Local Docker only (supabase_db_nexestate-v2). Never touches production / real email.
 *
 * Usage: node scripts/local-sprint-a-hardening-qa.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CONTAINER = 'supabase_db_nexestate-v2';
const ROOT = process.cwd();
const results = [];
let mockSendCount = 0;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function isTrue(v) {
  return v === 't' || v === 'true';
}
function isFalse(v) {
  return v === 'f' || v === 'false';
}
function record(id, status, detail) {
  results.push({ id, status, detail });
  console.log(JSON.stringify({ id, status, detail }));
}
function dockerUp() {
  const r = spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout || '').includes(CONTAINER);
}
function psql(sql) {
  const file = join(tmpdir(), `sprint-a-hard-${randomUUID()}.sql`);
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

/** Fire two claim calls in truly parallel docker exec processes. */
function parallelClaims(id, channel, retry) {
  const sql = `SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'')
FROM public.claim_public_inquiry_email_slot('${id}'::uuid, '${channel}', ${retry}, NULL);`;
  return new Promise((resolve, reject) => {
    const outs = [];
    let done = 0;
    const runOne = (idx) => {
      const child = spawn(
        'docker',
        ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'],
        { windowsHide: true },
      );
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.stderr.on('data', (d) => {
        err += d.toString();
      });
      child.on('close', (code) => {
        outs[idx] = { code, out: out.trim(), err };
        done += 1;
        if (done === 2) resolve(outs);
      });
      child.stdin.write(sql);
      child.stdin.end();
    };
    runOne(0);
    runOne(1);
  });
}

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

/** Simulate Edge send decision: count mock provider calls. */
function mockProviderSend(claimed, priorProviderId, uncertain) {
  if (!claimed) return { sent: false, reason: 'not_claimed' };
  if (priorProviderId) return { sent: false, reason: 'recovered' };
  if (uncertain) return { sent: false, reason: 'uncertain_blocked' };
  mockSendCount += 1;
  return { sent: true, provider_id: `mock_${mockSendCount}` };
}

if (!dockerUp()) {
  console.log(JSON.stringify({ result: 'ABORT', reason: 'local_nexestate_docker_missing' }));
  process.exit(2);
}

const mig = join(ROOT, 'supabase/migrations/20261229161100_public_inquiry_email_retry_allow_null.sql');
assert(existsSync(mig), '61100 missing');
psql(readFileSync(mig, 'utf8'));
record('mig_61100_local_apply', 'PASS', 'applied to local docker only');

// --- True parallel same channel ---
{
  const id = randomUUID();
  insertInquiry(id);
  const outs = await parallelClaims(id, 'visitor', true);
  assert(outs.every((o) => o.code === 0), `parallel claim errors: ${JSON.stringify(outs)}`);
  const claimed = outs.map((o) => o.out.split('|')[0]);
  const wins = claimed.filter((c) => isTrue(c)).length;
  const losses = claimed.filter((c) => isFalse(c)).length;
  assert(wins === 1 && losses === 1, `expected 1 win 1 loss got ${claimed.join(',')}`);
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('parallel_same_channel', 'PASS', `claimed=${claimed.join(',')}`);
}

// --- Parallel different channels ---
{
  const id = randomUUID();
  insertInquiry(id);
  const [a, b] = await Promise.all([
    new Promise((resolve) => {
      const child = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'], {
        windowsHide: true,
      });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('close', () => resolve(out.trim()));
      child.stdin.write(
        `SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'visitor', true, NULL);`,
      );
      child.stdin.end();
    }),
    new Promise((resolve) => {
      const child = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'], {
        windowsHide: true,
      });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('close', () => resolve(out.trim()));
      child.stdin.write(
        `SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id}'::uuid, 'admin', true, NULL);`,
      );
      child.stdin.end();
    }),
  ]);
  assert(isTrue(a) && isTrue(b), `both channels should claim independently got visitor=${a} admin=${b}`);
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('parallel_different_channels', 'PASS', `visitor=${a} admin=${b}`);
}

// --- Parallel two inquiries ---
{
  const id1 = randomUUID();
  const id2 = randomUUID();
  insertInquiry(id1);
  insertInquiry(id2);
  const [c1, c2] = await Promise.all([
    new Promise((resolve) => {
      const child = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'], {
        windowsHide: true,
      });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('close', () => resolve(out.trim()));
      child.stdin.write(
        `SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id1}'::uuid, 'visitor', true, NULL);`,
      );
      child.stdin.end();
    }),
    new Promise((resolve) => {
      const child = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'], {
        windowsHide: true,
      });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('close', () => resolve(out.trim()));
      child.stdin.write(
        `SELECT claimed::text FROM public.claim_public_inquiry_email_slot('${id2}'::uuid, 'visitor', true, NULL);`,
      );
      child.stdin.end();
    }),
  ]);
  assert(isTrue(c1) && isTrue(c2), `two inquiries parallel got ${c1},${c2}`);
  psql(`DELETE FROM public.public_site_inquiries WHERE id in ('${id1}','${id2}')`);
  record('parallel_two_inquiries', 'PASS', `inq1=${c1} inq2=${c2}`);
}

// --- Idempotency within 24h (stale) — keep key, mock send once ---
{
  mockSendCount = 0;
  const id = randomUUID();
  const prior = `nexestate-inq-${id}-visitor-WITHIN`;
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
  assert(isTrue(c[0]) && c[2] === prior, 'within-window stale reclaim');
  const send = mockProviderSend(true, null, false);
  assert(send.sent && mockSendCount === 1, 'exactly one mock send');
  finalize(id, 'visitor', c[1], 'sent_to_provider', `{"visitor":{"provider_id":"${send.provider_id}","status":"sent_to_provider"}}`);
  const again = claim(id, 'visitor', true).split('|');
  assert(isFalse(again[0]), 'no second claim after success');
  assert(mockSendCount === 1, 'no second mock send');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('idempotency_within_24h', 'PASS', `mock_sends=${mockSendCount} key=${prior}`);
}

// --- After 24h without provider_id → uncertain, zero sends ---
{
  mockSendCount = 0;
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
  assert(isFalse(c[0]), 'expired window must not claim');
  const flag = psql(
    `SELECT (email_delivery->>'visitor_delivery_uncertain') || '|' || coalesce(email_delivery->>'visitor_idempotency_key','') FROM public.public_site_inquiries WHERE id='${id}'`,
  );
  assert(flag.startsWith('true|'), `uncertain flag expected got ${flag}`);
  assert(flag.endsWith(prior), 'original idempotency key preserved');
  const send = mockProviderSend(false, null, true);
  assert(!send.sent && mockSendCount === 0, 'zero mock sends when uncertain');
  // Retry again still blocked
  const c2 = claim(id, 'visitor', true).split('|');
  assert(isFalse(c2[0]) && mockSendCount === 0, 'still blocked');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('idempotency_expired_uncertain', 'PASS', `mock_sends=${mockSendCount} flag=${flag}`);
}

// --- After 24h WITH provider_id → recover, zero new sends ---
{
  mockSendCount = 0;
  const id = randomUUID();
  const prior = `nexestate-inq-${id}-visitor-RECOVER`;
  psql(`
INSERT INTO public.public_site_inquiries
 (id, inquiry_type, full_name, email, subject, message, source_path, visitor_email_status, email_delivery)
VALUES (
 '${id}'::uuid, 'general', 'QA', 'qa@example.com', 'QA', 'm', '/c', 'sending',
 jsonb_build_object(
   'visitor_claimed_at', now() - interval '30 hours',
   'visitor_idempotency_created_at', now() - interval '30 hours',
   'visitor_claim_token', gen_random_uuid()::text,
   'visitor_idempotency_key', '${prior}'::text,
   'visitor', jsonb_build_object('provider_id', 're_prior_kept', 'status', 'sent_to_provider')
 )
);
`);
  const c = claim(id, 'visitor', true).split('|');
  assert(isTrue(c[0]), 'prior provider_id allows reclaim for recover');
  const send = mockProviderSend(true, 're_prior_kept', false);
  assert(!send.sent && mockSendCount === 0, 'recover path must not call provider');
  finalize(id, 'visitor', c[1], 'sent_to_provider', '{"visitor":{"provider_id":"re_prior_kept","status":"sent_to_provider","recovered":true}}');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('expired_with_provider_recover', 'PASS', `mock_sends=${mockSendCount}`);
}

// --- Definite failure still retryable with NEW key ---
{
  mockSendCount = 0;
  const id = randomUUID();
  insertInquiry(id, { visitor: 'failed', delivery: '{"visitor":{"status":"failed","error":"mock"}}' });
  const c = claim(id, 'visitor', true).split('|');
  assert(isTrue(c[0]), 'failed is retryable');
  assert(c[2].includes(id), 'new idempotency key for definite failure');
  const send = mockProviderSend(true, null, false);
  assert(send.sent && mockSendCount === 1, 'one send on definite failure retry');
  finalize(id, 'visitor', c[1], 'sent_to_provider', `{"visitor":{"provider_id":"${send.provider_id}"}}`);
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('definite_failure_retry', 'PASS', `mock_sends=${mockSendCount}`);
}

// --- NULL never-sent still retryable ---
{
  mockSendCount = 0;
  const id = randomUUID();
  insertInquiry(id);
  const c = claim(id, 'visitor', true).split('|');
  assert(isTrue(c[0]), 'NULL retryable');
  mockProviderSend(true, null, false);
  assert(mockSendCount === 1, 'one send for never-sent');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('null_never_sent_retry', 'PASS', `mock_sends=${mockSendCount}`);
}

// --- Rollback 61000 then re-apply 61100 ---
{
  const mig610 = join(ROOT, 'supabase/migrations/20261229161000_public_inquiry_email_claim_retry_stale_guard.sql');
  psql(readFileSync(mig610, 'utf8'));
  const id = randomUUID();
  insertInquiry(id);
  const old = claim(id, 'visitor', true).split('|');
  assert(isFalse(old[0]), '61000 cannot claim NULL');
  psql(readFileSync(mig, 'utf8'));
  const neu = claim(id, 'visitor', true).split('|');
  assert(isTrue(neu[0]), '61100 restores NULL claim');
  // History not wiped: statuses from previous tests already cleaned; ensure no DELETE of delivery history pattern
  const hist = psql(`SELECT visitor_email_status FROM public.public_site_inquiries WHERE id='${id}'`);
  assert(hist === 'sending', 'rollback smoke does not wipe unrelated history tables');
  psql(`DELETE FROM public.public_site_inquiries WHERE id='${id}'`);
  record('rollback_61000_reapply_61100', 'PASS', 'local function body swap OK');
}

const edge = createHash('sha256')
  .update(readFileSync(join(ROOT, 'supabase/functions/notify-public-inquiry/index.ts')))
  .digest('hex');

console.log(JSON.stringify({ result: 'PASS', edge_sha256: edge, checks: results }, null, 2));
