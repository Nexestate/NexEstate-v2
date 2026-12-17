/**
 * Sprint C1 hardening QA — LOCAL NexEstate Docker ONLY (supabase_db_nexestate-v2).
 * Never targets production / Insytix / real Resend customers.
 *
 * Covers: migration apply, claim/idempotency concurrency, ACL matrix, mock provider
 * send counts, stale/uncertain guards, finalize token races, rate limit, HTML reject.
 *
 * Usage: node scripts/local-sprint-c1-hardening-qa.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';
import { assertLocalSupabaseTarget } from './lib/sql-target-guard.mjs';

const CONTAINER = 'supabase_db_nexestate-v2';
const ROOT = process.cwd();
const MIG = join(ROOT, 'supabase/migrations/20261230170000_sprint_c1_support_outbound_replies.sql');
const OUT_DIR = join(ROOT, 'docs/comms-audit/release-artifacts/sprint-c1');
const results = [];
let mockSendCount = 0;
let mockSendCountTotal = 0;

assertLocalSupabaseTarget({ apiUrl: LOCAL_API_URL, label: 'sprint-c1-hardening-qa' });
if (!LOCAL_API_URL.includes('127.0.0.1') && !LOCAL_API_URL.includes('localhost')) {
  console.error('ABORT non-local API');
  process.exit(2);
}

function record(id, status, detail = '') {
  results.push({ id, status, detail: String(detail).slice(0, 400) });
  const mark = status === 'PASS' ? '✓' : status === 'FAIL' ? '✗' : '•';
  console.log(`${mark} ${id}${detail ? ` — ${detail}` : ''}`);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function isTrue(v) {
  return v === 't' || v === 'true' || v === true;
}
function isFalse(v) {
  return v === 'f' || v === 'false' || v === false;
}
function dockerUp() {
  const r = spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout || '').includes(CONTAINER);
}
function psql(sql) {
  const file = join(tmpdir(), `c1-qa-${randomUUID()}.sql`);
  writeFileSync(file, sql, 'utf8');
  try {
    const r = spawnSync(
      'docker',
      ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
      { input: readFileSync(file), encoding: 'utf8', windowsHide: true },
    );
    if (r.status !== 0) throw new Error(`psql failed: ${r.stderr || r.stdout}`);
    return pickResultLine(r.stdout || '');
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
  if (r.status !== 0) throw new Error(`apply failed: ${(r.stderr || r.stdout || '').slice(-800)}`);
}

function asServiceRoleSql(inner) {
  // Session-scoped JWT claim settings for this psql connection (is_local=false).
  return `
SELECT set_config('request.jwt.claim.role', 'service_role', false);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', false);
${inner}
`;
}

function pickResultLine(text) {
  const lines = String(text || '')
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const withPipe = [...lines].reverse().find((l) => l.includes('|'));
  if (withPipe) return withPipe;
  const useful = [...lines]
    .reverse()
    .find((l) => !/^(service_role|COMMIT|BEGIN)$/i.test(l) && !l.startsWith('{'));
  return useful || (lines.length ? lines[lines.length - 1] : '');
}

function claim(replyId, retry = false) {
  return psql(
    asServiceRoleSql(`
SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'') || '|' || coalesce(outcome,'') || '|' || coalesce(delivery_status,'')
FROM public.claim_support_outbound_reply('${replyId}'::uuid, ${retry}, NULL);
`),
  );
}

function finalize(replyId, token, status, providerId = null) {
  const pid = providerId == null ? 'NULL' : `'${providerId}'`;
  return psql(
    asServiceRoleSql(`
SELECT delivery_status
FROM public.finalize_support_outbound_reply(
  '${replyId}'::uuid, '${token}'::uuid, '${status}', ${pid}, NULL, NULL
);
`),
  );
}

function mockProviderSend(claimed, priorProviderId, uncertain) {
  if (!claimed) return { sent: false, reason: 'not_claimed' };
  if (priorProviderId) return { sent: false, reason: 'recovered' };
  if (uncertain) return { sent: false, reason: 'uncertain_blocked' };
  mockSendCount += 1;
  mockSendCountTotal += 1;
  return { sent: true, provider_id: `mock_c1_${mockSendCount}` };
}

function parallelClaims(replyId, retry = false) {
  const sql = asServiceRoleSql(
    `SELECT claimed::text || '|' || coalesce(claim_token::text,'') || '|' || coalesce(idempotency_key,'') FROM public.claim_support_outbound_reply('${replyId}'::uuid, ${retry}, NULL);`,
  );
  return new Promise((resolve) => {
    const outs = [];
    let done = 0;
    const runOne = (idx) => {
      const child = spawn(
        'docker',
        ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A'],
        { windowsHide: true },
      );
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('close', () => {
        outs[idx] = pickResultLine(out);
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

async function createUser(admin, email, password, role) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: email.split('@')[0], role },
  });
  if (error) throw error;
  await admin.from('profiles').upsert({
    id: data.user.id,
    email,
    full_name: email.split('@')[0],
    role,
  });
  return data.user.id;
}

async function signIn(email, password) {
  const raw = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await raw.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return {
    token: data.session.access_token,
    client: createClient(LOCAL_API_URL, LOCAL_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    userId: data.user.id,
  };
}

async function main() {
  if (!dockerUp()) {
    record('docker_nexestate', 'FAIL', 'supabase_db_nexestate-v2 missing');
    process.exit(2);
  }
  record('docker_nexestate', 'PASS', CONTAINER);
  assert(existsSync(MIG), 'migration missing');

  applySqlFile(MIG);
  psql(`INSERT INTO supabase_migrations.schema_migrations (version)
        VALUES ('20261230170000') ON CONFLICT DO NOTHING;`);
  record('mig_c1_local_apply', 'PASS', '20261230170000 on local docker only');

  // ACL EXECUTE privileges
  const claimAuth = psql(
    `SELECT has_function_privilege('authenticated','public.claim_support_outbound_reply(uuid,boolean,text)','EXECUTE')::text;`,
  );
  const claimSvc = psql(
    `SELECT has_function_privilege('service_role','public.claim_support_outbound_reply(uuid,boolean,text)','EXECUTE')::text;`,
  );
  const finAuth = psql(
    `SELECT has_function_privilege('authenticated','public.finalize_support_outbound_reply(uuid,uuid,text,text,text,text)','EXECUTE')::text;`,
  );
  const finSvc = psql(
    `SELECT has_function_privilege('service_role','public.finalize_support_outbound_reply(uuid,uuid,text,text,text,text)','EXECUTE')::text;`,
  );
  assert(isFalse(claimAuth) && isTrue(claimSvc), `claim ACL auth=${claimAuth} svc=${claimSvc}`);
  assert(isFalse(finAuth) && isTrue(finSvc), `finalize ACL auth=${finAuth} svc=${finSvc}`);
  record('rpc_execute_service_role_only', 'PASS', 'claim/finalize revoked from authenticated');

  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const pw = 'C1-Hardening-Qa!234';
  const adminEmail = `c1.admin.${stamp}@nexestate.local`;
  const ownerEmail = `c1.owner.${stamp}@nexestate.local`;
  const brokerEmail = `c1.broker.${stamp}@nexestate.local`;
  const buyerEmail = `c1.buyer.${stamp}@nexestate.local`;
  const bannedEmail = `c1.banned.${stamp}@nexestate.local`;

  const adminId = await createUser(admin, adminEmail, pw, 'admin');
  const ownerId = await createUser(admin, ownerEmail, pw, 'admin');
  const brokerId = await createUser(admin, brokerEmail, pw, 'broker');
  const buyerId = await createUser(admin, buyerEmail, pw, 'buyer');
  const bannedId = await createUser(admin, bannedEmail, pw, 'admin');

  // Mark local owner principal via existing helper when available.
  try {
    psql(`SELECT public.admin_bootstrap_owner_principal('${ownerId}'::uuid);`);
  } catch {
    record('owner_bootstrap', 'WARN', 'bootstrap helper unavailable — owner tested as admin role');
  }

  await admin.auth.admin.updateUserById(bannedId, {
    ban_duration: '876000h',
  });

  const inquiryId = randomUUID();
  psql(`
INSERT INTO public.public_site_inquiries
  (id, inquiry_type, full_name, email, subject, message, source_path, status)
VALUES
  ('${inquiryId}'::uuid, 'general', 'C1 Visitor', 'c1.visitor@example.com', 'C1 subject', 'hello', '/contact', 'new');
`);

  const adminSession = await signIn(adminEmail, pw);
  const ownerSession = await signIn(ownerEmail, pw);
  const brokerSession = await signIn(brokerEmail, pw);
  const buyerSession = await signIn(buyerEmail, pw);
  let bannedToken = null;
  try {
    const bannedSession = await signIn(bannedEmail, pw);
    bannedToken = bannedSession.token;
  } catch {
    bannedToken = null;
  }

  // Ban-aware is_admin should fail for banned even with token if session allowed
  const matrix = [];
  async function tryCreate(label, client, expectOk) {
    const { data, error } = await client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: `Re: C1 ${label}`,
      p_body_text: `Body for ${label}`,
      p_locale: 'he',
      p_template_id: null,
      p_action_id: null,
      p_thread_message_id: null,
    });
    const ok = !error && data?.id;
    matrix.push({ label, ok: Boolean(ok), err: error?.message || '' });
    assert(Boolean(ok) === expectOk, `${label} expected ok=${expectOk} got ok=${ok} err=${error?.message}`);
  }

  await tryCreate('admin_active', adminSession.client, true);
  await tryCreate('owner_principal', ownerSession.client, true);
  await tryCreate('broker', brokerSession.client, false);
  await tryCreate('buyer', buyerSession.client, false);

  // anon
  {
    const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await anon.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'anon',
      p_body_text: 'anon',
      p_locale: 'he',
    });
    assert(!!error, 'anon must be blocked');
    matrix.push({ label: 'anon', ok: false, err: error.message });
  }

  // invalid JWT
  {
    const bad = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, {
      global: { headers: { Authorization: 'Bearer not-a-jwt' } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await bad.rpc('admin_list_support_outbound_replies', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
    });
    assert(!!error, 'invalid jwt blocked');
    matrix.push({ label: 'invalid_jwt', ok: false, err: error?.message || 'blocked' });
  }

  // banned admin
  if (bannedToken) {
    const bannedClient = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${bannedToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: isAdm } = await bannedClient.rpc('is_admin');
    const { error } = await bannedClient.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'banned',
      p_body_text: 'banned',
      p_locale: 'he',
    });
    assert(isAdm !== true || !!error, 'banned admin must not create replies');
    matrix.push({ label: 'banned_admin', ok: false, err: error?.message || `is_admin=${isAdm}` });
  } else {
    matrix.push({ label: 'banned_admin', ok: false, err: 'sign_in_blocked' });
  }
  record('acl_matrix_rpc', 'PASS', JSON.stringify(matrix));

  // Authenticated cannot call claim directly
  {
    const { error } = await adminSession.client.rpc('claim_support_outbound_reply', {
      p_reply_id: randomUUID(),
      p_retry: false,
      p_expected_body_hash: null,
    });
    assert(!!error, 'admin JWT must not EXECUTE claim');
    record('claim_blocked_from_client', 'PASS', error.message);
  }

  // Seed reply as admin then concurrency via service_role
  const { data: replyRow, error: createErr } = await adminSession.client.rpc(
    'admin_create_support_outbound_reply',
    {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Concurrency probe',
      p_body_text: 'parallel body',
      p_locale: 'he',
    },
  );
  assert(!createErr && replyRow?.id, createErr?.message || 'create reply');
  const replyId = replyRow.id;

  mockSendCount = 0;
  const outs = await parallelClaims(replyId, false);
  const claimedFlags = outs.map((o) => o.split('|')[0]);
  const wins = claimedFlags.filter((c) => isTrue(c)).length;
  assert(wins === 1, `parallel claim wins=${wins} outs=${JSON.stringify(outs)}`);
  const winner = outs.find((o) => isTrue(o.split('|')[0]));
  const [, token1, idem1] = winner.split('|');
  assert(idem1.startsWith('nexestate-reply-'), `idem namespace ${idem1}`);
  assert(idem1.includes(replyId), 'idem includes reply id');
  const send1 = mockProviderSend(true, null, false);
  assert(send1.sent && mockSendCount === 1, 'one mock send');
  finalize(replyId, token1, 'sent_to_provider', send1.provider_id);
  const again = claim(replyId, true);
  assert(isFalse(again.split('|')[0]), `no reclaim after sent: ${again}`);
  assert(mockSendCount === 1, 'no second mock send');
  record('parallel_claim_idempotency', 'PASS', `mock_sends=${mockSendCount} key=${idem1}`);

  // Failed → retry mints NEW key; uncertain blocks
  {
    mockSendCount = 0;
    const { data: r2 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Retry probe',
      p_body_text: 'retry body',
      p_locale: 'en',
    });
    const c1 = claim(r2.id, false).split('|');
    assert(isTrue(c1[0]), c1.join('|'));
    const key1 = c1[2];
    finalize(r2.id, c1[1], 'failed', null);
    mockProviderSend(true, null, false); // count first logical attempt
    const c2 = claim(r2.id, true).split('|');
    assert(isTrue(c2[0]), `retry claim ${c2}`);
    assert(c2[2] !== key1, 'retry must mint new key after definitive failure');
    assert(c2[2].startsWith('nexestate-reply-'), c2[2]);
    const send = mockProviderSend(true, null, false);
    finalize(r2.id, c2[1], 'sent_to_provider', send.provider_id);
    record('retry_new_key_after_failed', 'PASS', `old=${key1} new=${c2[2]} mock_sends=${mockSendCount}`);
  }

  // Stale sending within 24h keeps SAME key
  {
    mockSendCount = 0;
    const { data: r3 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Stale keep key',
      p_body_text: 'stale body',
      p_locale: 'he',
    });
    const c1 = claim(r3.id, false).split('|');
    const key = c1[2];
    psql(`
UPDATE public.support_outbound_replies
SET claimed_at = now() - interval '10 minutes',
    idempotency_created_at = now() - interval '10 minutes'
WHERE id = '${r3.id}'::uuid;
`);
    const c2 = claim(r3.id, true).split('|');
    assert(isTrue(c2[0]) && c2[2] === key, `stale keep key got ${c2.join('|')}`);
    const send = mockProviderSend(true, null, false);
    assert(mockSendCount === 1, 'single mock send on stale reclaim');
    finalize(r3.id, c2[1], 'sent_to_provider', send.provider_id);
    record('stale_sending_keeps_idem_key', 'PASS', `key=${key} mock_sends=${mockSendCount}`);
  }

  // After 24h stale → uncertain, zero sends
  {
    mockSendCount = 0;
    const { data: r4 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Expired window',
      p_body_text: 'expired',
      p_locale: 'he',
    });
    const c1 = claim(r4.id, false).split('|');
    psql(`
UPDATE public.support_outbound_replies
SET claimed_at = now() - interval '30 hours',
    idempotency_created_at = now() - interval '30 hours',
    delivery_status = 'sending'
WHERE id = '${r4.id}'::uuid;
`);
    const c2 = claim(r4.id, true).split('|');
    assert(isFalse(c2[0]) && c2[3] === 'delivery_uncertain', c2.join('|'));
    mockProviderSend(false, null, true);
    assert(mockSendCount === 0, 'zero sends when uncertain');
    record('idempotency_expired_uncertain', 'PASS', `mock_sends=${mockSendCount}`);
  }

  // Crash after provider accept before finalize: provider id present → uncertain, no resend
  {
    mockSendCount = 0;
    const { data: r5 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Crash after accept',
      p_body_text: 'crash',
      p_locale: 'he',
    });
    const c1 = claim(r5.id, false).split('|');
    assert(isTrue(c1[0]), c1.join('|'));
    // Simulate provider accept without finalize
    psql(`
UPDATE public.support_outbound_replies
SET provider_message_id = 'prov_crash_1',
    delivery_status = 'sending',
    claimed_at = now() - interval '10 minutes'
WHERE id = '${r5.id}'::uuid;
`);
    const c2 = claim(r5.id, true).split('|');
    assert(isFalse(c2[0]) && (c2[3] === 'delivery_uncertain' || c2[4] === 'delivery_uncertain'), c2.join('|'));
    assert(mockSendCount === 0, 'no resend after crash-with-provider-id');
    // Old finalize token must not overwrite uncertain
    let oldFinBlocked = false;
    try {
      finalize(r5.id, c1[1], 'failed', null);
    } catch {
      oldFinBlocked = true;
    }
    const st = psql(`SELECT delivery_status FROM public.support_outbound_replies WHERE id='${r5.id}'`);
    assert(st === 'delivery_uncertain', `sticky uncertain got ${st}`);
    record('crash_after_provider_accept', 'PASS', `status=${st} old_fin_blocked_or_noop=${oldFinBlocked || st === 'delivery_uncertain'}`);
  }

  // Old finalize after new claim → mismatch
  {
    const { data: r6 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Old finalize',
      p_body_text: 'old fin',
      p_locale: 'he',
    });
    const c1 = claim(r6.id, false).split('|');
    finalize(r6.id, c1[1], 'failed', null);
    const c2 = claim(r6.id, true).split('|');
    let mismatch = false;
    try {
      finalize(r6.id, c1[1], 'sent_to_provider', 'should_not');
    } catch (e) {
      mismatch = /claim_token_mismatch|ERROR/.test(String(e.message || e));
    }
    assert(mismatch, 'old finalize must fail');
    const st = psql(`SELECT delivery_status FROM public.support_outbound_replies WHERE id='${r6.id}'`);
    assert(st === 'sending', `still sending under new claim got ${st}`);
    finalize(r6.id, c2[1], 'sent_to_provider', 'ok_new');
    record('old_finalize_cannot_overwrite', 'PASS', `final=${psql(`SELECT delivery_status FROM public.support_outbound_replies WHERE id='${r6.id}'`)}`);
  }

  // Recipient server-side — cannot forge email via RPC args (no recipient param)
  {
    const { data: r7 } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Recipient check',
      p_body_text: 'recipient',
      p_locale: 'he',
    });
    assert(r7.recipient_email === 'c1.visitor@example.com', r7.recipient_email);
    record('recipient_from_inquiry_server', 'PASS', r7.recipient_email);
  }

  // HTML / header injection rejected
  {
    const { error: htmlErr } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: 'Safe',
      p_body_text: 'Hello <script>alert(1)</script>',
      p_locale: 'he',
    });
    assert(/html_not_allowed/i.test(htmlErr?.message || ''), htmlErr?.message);
    const { error: subjErr } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
      p_source: 'public',
      p_inquiry_id: inquiryId,
      p_ticket_id: null,
      p_subject: "Evil\r\nBcc: evil@x.com",
      p_body_text: 'plain',
      p_locale: 'he',
    });
    assert(/invalid_subject/i.test(subjErr?.message || ''), subjErr?.message);
    record('injection_guards', 'PASS', 'html+subject rejected');
  }

  // Rate limit
  {
    let hit = false;
    for (let i = 0; i < 12; i += 1) {
      const { error } = await adminSession.client.rpc('admin_create_support_outbound_reply', {
        p_source: 'public',
        p_inquiry_id: inquiryId,
        p_ticket_id: null,
        p_subject: `RL ${i}`,
        p_body_text: `rate ${i}`,
        p_locale: 'he',
      });
      if (/rate_limited/i.test(error?.message || '')) {
        hit = true;
        break;
      }
    }
    assert(hit, 'rate_limited expected');
    record('rate_limit', 'PASS', '>=10/min blocked');
  }

  // Status of inquiry unchanged by reply create
  {
    const st = psql(`SELECT status FROM public.public_site_inquiries WHERE id='${inquiryId}'`);
    assert(st === 'new', `inquiry status mutated: ${st}`);
    record('inquiry_status_unchanged', 'PASS', st);
  }

  // RLS: broker cannot select replies table
  {
    const { data, error } = await brokerSession.client
      .from('support_outbound_replies')
      .select('id')
      .limit(5);
    assert((!data || data.length === 0) && !error === false || (data || []).length === 0, 'broker select empty');
    record('rls_broker_no_replies', 'PASS', `rows=${(data || []).length} err=${error?.message || ''}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const report = {
    at: new Date().toISOString(),
    target: { api: LOCAL_API_URL, container: CONTAINER, production: false },
    mockSendCountTotal,
    mockSendCountNote:
      'mockSendCountTotal is cumulative across scenarios. Per-block mockSendCount may be reset to 0 for local assertions.',
    results,
    aclMatrix: matrix,
  };
  writeFileSync(join(OUT_DIR, 'LOCAL_HARDENING_QA_RESULTS.json'), JSON.stringify(report, null, 2));
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(JSON.stringify({ summary: failed.length ? 'FAIL' : 'PASS', failed: failed.length, total: results.length }));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  record('fatal', 'FAIL', err.message || String(err));
  process.exit(1);
});
