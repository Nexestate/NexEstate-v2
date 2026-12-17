/**
 * Sprint C1 — real HTTP Edge QA against local NexEstate stack ONLY.
 * Target: http://127.0.0.1:54421/functions/v1/admin-reply-inquiry
 * Provider: local mock (kong URL) with measurable rows in support_reply_provider_attempts.
 * Never production / never real Resend customers.
 *
 * Usage: node scripts/local-sprint-c1-edge-http-qa.mjs
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';
import { assertLocalSupabaseTarget } from './lib/sql-target-guard.mjs';

const API = LOCAL_API_URL;
const ANON = LOCAL_ANON_KEY;
const SERVICE = LOCAL_SERVICE_ROLE_KEY;
const EDGE = `${API}/functions/v1/admin-reply-inquiry`;
const CONTAINER = 'supabase_db_nexestate-v2';
const ROOT = process.cwd();
const OUT = join(ROOT, 'docs/comms-audit/release-artifacts/sprint-c1/EDGE_HTTP_QA_RESULTS.json');
const FLAG_MIG = join(ROOT, 'supabase/migrations/20261230171000_sprint_c1_edge_gate_flags.sql');
const BASE_MIG = join(ROOT, 'supabase/migrations/20261230170000_sprint_c1_support_outbound_replies.sql');

assertLocalSupabaseTarget({ apiUrl: API, label: 'c1-edge-http-qa' });

const results = [];
function record(id, status, detail = '') {
  results.push({ id, status, detail: String(detail).slice(0, 500) });
  console.log(`${status === 'PASS' ? '✓' : status === 'FAIL' ? '✗' : '•'} ${id}${detail ? ` — ${detail}` : ''}`);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function psql(sql) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql, encoding: 'utf8', windowsHide: true },
  );
  if (r.status !== 0) throw new Error(`psql: ${r.stderr || r.stdout}`);
  return (r.stdout || '').trim();
}
function applySql(path) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input: readFileSync(path), encoding: 'utf8', windowsHide: true },
  );
  if (r.status !== 0) throw new Error(`apply ${path}: ${(r.stderr || r.stdout || '').slice(-600)}`);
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
  const raw = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await raw.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return {
    token: data.session.access_token,
    userId: data.user.id,
    client: createClient(API, ANON, {
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

async function edgePost(token, body) {
  const res = await fetch(EDGE, {
    method: 'POST',
    headers: {
      apikey: ANON,
      Authorization: token ? `Bearer ${token}` : '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return { status: res.status, json, text: text.slice(0, 400) };
}

function mockAttemptCount(sinceIso) {
  return Number(
    psql(
      `SELECT count(*)::text FROM public.support_reply_provider_attempts
       WHERE provider = 'mock' AND created_at >= '${sinceIso}'::timestamptz;`,
    ) || '0',
  );
}

function insertInquiry(email, subject = 'C1 Edge QA') {
  const id = randomUUID();
  psql(`
INSERT INTO public.public_site_inquiries
  (id, inquiry_type, full_name, email, subject, message, source_path, status)
VALUES
  ('${id}'::uuid, 'general', 'Edge QA', '${email}', '${subject}', 'msg', '/qa', 'new');
`);
  return id;
}

async function createQueuedReply(client, inquiryId, subject = 'Re: Edge QA') {
  const { data, error } = await client.rpc('admin_create_support_outbound_reply', {
    p_source: 'public',
    p_inquiry_id: inquiryId,
    p_ticket_id: null,
    p_subject: subject,
    p_body_text: 'Synthetic staff reply body for local Edge QA.',
    p_locale: 'he',
    p_template_id: null,
    p_action_id: null,
    p_thread_message_id: null,
  });
  if (error) throw error;
  return data;
}

async function main() {
  assert(existsSync(BASE_MIG) && existsSync(FLAG_MIG), 'migrations missing');
  applySql(BASE_MIG);
  applySql(FLAG_MIG);
  psql(`INSERT INTO supabase_migrations.schema_migrations(version) VALUES
    ('20261230170000'),('20261230171000') ON CONFLICT DO NOTHING;`);
  const seeded = psql(
    `SELECT value FROM public.support_runtime_flags WHERE key='support_reply_send_disabled';`,
  );
  assert(seeded === 'true', `migration seed must be true (fail-closed), got ${seeded}`);
  record('kill_switch_seed_default_true', 'PASS', seeded);
  // Local QA opens the gate only after verifying the production-safe seed.
  psql(`UPDATE public.support_runtime_flags SET value='false', updated_at=now()
        WHERE key='support_reply_send_disabled';`);
  record('local_migrations', 'PASS', '170000+171000 applied locally');

  const admin = createClient(API, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const stamp = Date.now();
  const pw = 'C1-Edge-Http-Qa!234';
  const adminEmail = `c1.edge.admin.${stamp}@nexestate.local`;
  const ownerEmail = `c1.edge.owner.${stamp}@nexestate.local`;
  const brokerEmail = `c1.edge.broker.${stamp}@nexestate.local`;
  const buyerEmail = `c1.edge.buyer.${stamp}@nexestate.local`;
  const bannedEmail = `c1.edge.banned.${stamp}@nexestate.local`;

  await createUser(admin, adminEmail, pw, 'admin');
  const ownerId = await createUser(admin, ownerEmail, pw, 'admin');
  await createUser(admin, brokerEmail, pw, 'broker');
  await createUser(admin, buyerEmail, pw, 'buyer');
  const bannedId = await createUser(admin, bannedEmail, pw, 'admin');

  // Precise Owner Principal: swap singleton row, verify is_owner_principal(), restore later.
  const priorOwner = psql(`SELECT user_id::text FROM public.platform_owner_principal WHERE id = true LIMIT 1;`);
  try {
  psql(`
UPDATE public.platform_owner_principal
SET user_id = '${ownerId}'::uuid, updated_at = now(), note = 'c1-edge-http-qa-temp'
WHERE id = true;
`);
  const ownerIs = psql(
    `SELECT public.is_owner_principal_user('${ownerId}'::uuid)::text;`,
  );
  assert(ownerIs === 't' || ownerIs === 'true', `owner principal not set: ${ownerIs}`);
  record('owner_principal_precise', 'PASS', `user=${ownerId} prior=${priorOwner || 'none'}`);

  const adminS = await signIn(adminEmail, pw);
  const ownerS = await signIn(ownerEmail, pw);
  const brokerS = await signIn(brokerEmail, pw);
  const buyerS = await signIn(buyerEmail, pw);
  const bannedS = await signIn(bannedEmail, pw);
  // Ban after token issued (stale JWT scenario).
  await admin.auth.admin.updateUserById(bannedId, { ban_duration: '876000h' });

  const since = new Date().toISOString();
  const matrix = [];

  // --- ACL matrix via HTTP Edge ---
  {
    const inq = insertInquiry(`ok+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const ok = await edgePost(adminS.token, { replyId: reply.id });
    matrix.push({ actor: 'admin', status: ok.status, outcome: ok.json?.outcome });
    assert(ok.status === 200 && ok.json?.outcome === 'sent_to_provider', JSON.stringify(ok));
  }
  {
    const inq = insertInquiry(`owner+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(ownerS.client, inq);
    const ok = await edgePost(ownerS.token, { replyId: reply.id });
    matrix.push({ actor: 'owner_principal', status: ok.status, outcome: ok.json?.outcome });
    assert(ok.status === 200 && ok.json?.outcome === 'sent_to_provider', JSON.stringify(ok));
    const ownerRpc = await ownerS.client.rpc('is_owner_principal');
    assert(ownerRpc.data === true, 'is_owner_principal must be true for owner session');
  }
  {
    const inq = insertInquiry(`broker-target+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const denied = await edgePost(brokerS.token, { replyId: reply.id });
    matrix.push({ actor: 'broker', status: denied.status, error: denied.json?.error });
    assert(denied.status === 403 || denied.json?.error === 'forbidden', JSON.stringify(denied));
  }
  {
    const inq = insertInquiry(`buyer-target+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const denied = await edgePost(buyerS.token, { replyId: reply.id });
    matrix.push({ actor: 'buyer', status: denied.status, error: denied.json?.error });
    assert(denied.status === 403 || denied.json?.error === 'forbidden', JSON.stringify(denied));
  }
  {
    const anon = await edgePost(null, { replyId: randomUUID() });
    matrix.push({ actor: 'anon', status: anon.status, error: anon.json?.error || anon.json?.message });
    assert(anon.status === 401 || anon.status === 403, JSON.stringify(anon));
  }
  {
    const bad = await edgePost('not-a-jwt', { replyId: randomUUID() });
    matrix.push({ actor: 'invalid_jwt', status: bad.status });
    assert(bad.status === 401, JSON.stringify(bad));
  }
  {
    const inq = insertInquiry(`banned-target+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const banned = await edgePost(bannedS.token, { replyId: reply.id });
    matrix.push({ actor: 'banned_admin_stale_jwt', status: banned.status, error: banned.json?.error });
    assert(
      banned.status === 401 || banned.status === 403 || banned.json?.error,
      JSON.stringify(banned),
    );
  }
  record('edge_acl_matrix', 'PASS', JSON.stringify(matrix));

  // --- Happy path measured mock ---
  const beforeHappy = mockAttemptCount(since);
  {
    const inq = insertInquiry(`happy+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const res = await edgePost(adminS.token, { replyId: reply.id });
    assert(res.json?.attemptedSend === true && res.json?.outcome === 'sent_to_provider', JSON.stringify(res));
    assert(String(res.json?.providerMessageId || '').startsWith('mock-reply-'), 'mock id');
  }
  const afterHappy = mockAttemptCount(since);
  assert(afterHappy === beforeHappy + 1, `happy mock count ${beforeHappy}->${afterHappy}`);
  record('edge_send_ok_measured', 'PASS', `mock_attempts ${beforeHappy}->${afterHappy}`);

  // --- Double click / parallel ---
  {
    const inq = insertInquiry(`parallel+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const before = mockAttemptCount(since);
    const [a, b] = await Promise.all([
      edgePost(adminS.token, { replyId: reply.id }),
      edgePost(adminS.token, { replyId: reply.id }),
    ]);
    const sends = [a, b].filter((r) => r.json?.attemptedSend === true).length;
    const after = mockAttemptCount(since);
    assert(sends === 1, `expected 1 attemptedSend got ${sends}`);
    assert(after === before + 1, `parallel mock ${before}->${after}`);
    record('edge_double_click_parallel', 'PASS', `attemptedSend=${sends} mock_delta=${after - before}`);
  }

  // --- fail before send ---
  {
    const inq = insertInquiry(`fail-before+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const before = mockAttemptCount(since);
    const res = await edgePost(adminS.token, { replyId: reply.id });
    assert(res.json?.outcome === 'all_failed' || res.status === 502, JSON.stringify(res));
    const after = mockAttemptCount(since);
    assert(after === before + 1, 'fail-before still records attempt');
    const st = psql(`SELECT delivery_status FROM public.support_outbound_replies WHERE id='${reply.id}'`);
    assert(st === 'failed', st);
    record('edge_fail_before_send', 'PASS', `status=${st} mock_delta=${after - before}`);
  }

  // --- timeout → uncertain, retry forbidden ---
  {
    const inq = insertInquiry(`timeout+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const before = mockAttemptCount(since);
    const res = await edgePost(adminS.token, { replyId: reply.id });
    assert(res.json?.outcome === 'delivery_uncertain', JSON.stringify(res));
    const after = mockAttemptCount(since);
    assert(after === before + 1, 'timeout records one attempt');
    const retry = await edgePost(adminS.token, { replyId: reply.id, retry: true });
    assert(retry.json?.attemptedSend === false, JSON.stringify(retry));
    assert(retry.json?.outcome === 'delivery_uncertain' || retry.json?.deliveryUncertain, JSON.stringify(retry));
    const afterRetry = mockAttemptCount(since);
    assert(afterRetry === after, 'no second mock send on uncertain retry');
    record('edge_timeout_uncertain_blocks_retry', 'PASS', `mock ${before}->${after}->${afterRetry}`);
  }

  // --- crash after provider accept before finalize ---
  {
    const inq = insertInquiry(`crash-finalize+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    const before = mockAttemptCount(since);
    const res = await edgePost(adminS.token, { replyId: reply.id });
    assert(res.json?.warning === 'simulated_crash_after_provider_accept', JSON.stringify(res));
    assert(res.json?.attemptedSend === true, 'send happened');
    const after = mockAttemptCount(since);
    assert(after === before + 1, 'crash still counted mock accept');
    const st = psql(
      `SELECT delivery_status || '|' || coalesce(provider_message_id,'') FROM public.support_outbound_replies WHERE id='${reply.id}'`,
    );
    assert(st.startsWith('sending|mock-reply-'), st);
    // Reclaim / retry should force uncertain because provider id present
    const retry = await edgePost(adminS.token, { replyId: reply.id, retry: true });
    assert(retry.json?.attemptedSend === false, JSON.stringify(retry));
    const afterRetry = mockAttemptCount(since);
    assert(afterRetry === after, 'no resend after crash-with-provider-id');
    const st2 = psql(`SELECT delivery_status FROM public.support_outbound_replies WHERE id='${reply.id}'`);
    assert(st2 === 'delivery_uncertain', st2);
    record('edge_crash_after_accept', 'PASS', `final=${st2} mock_delta=${after - before}`);
  }

  // --- retry allowed after failed ---
  {
    const inq = insertInquiry(`retry-ok+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(adminS.client, inq);
    // Force failed without provider id via fail-before first... email is fail-before domain
    // Use normal email, send once success, can't retry. Instead fail via SQL then retry edge.
    psql(`
UPDATE public.support_outbound_replies
SET delivery_status='failed', claim_token=NULL, provider_message_id=NULL, delivery_uncertain=false
WHERE id='${reply.id}'::uuid;
`);
    const before = mockAttemptCount(since);
    const res = await edgePost(adminS.token, { replyId: reply.id, retry: true });
    assert(res.json?.outcome === 'sent_to_provider' && res.json?.attemptedSend === true, JSON.stringify(res));
    const after = mockAttemptCount(since);
    assert(after === before + 1, `retry mock ${before}->${after}`);
    record('edge_retry_allowed_after_failed', 'PASS', `mock_delta=${after - before}`);
  }

  // --- kill switch explicit true ---
  {
    psql(`UPDATE public.support_runtime_flags SET value='true', updated_at=now()
          WHERE key='support_reply_send_disabled';`);
    const inq = insertInquiry(`kill+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(ownerS.client, inq);
    const before = mockAttemptCount(since);
    const res = await edgePost(ownerS.token, { replyId: reply.id });
    assert(res.status === 503 && res.json?.error === 'support_reply_send_disabled', JSON.stringify(res));
    const after = mockAttemptCount(since);
    assert(after === before, 'kill switch must not call provider');
    record('edge_kill_switch', 'PASS', `status=${res.status} mock_unchanged=${after === before}`);
  }

  // --- fail-closed: missing flag row ---
  {
    psql(`DELETE FROM public.support_runtime_flags WHERE key='support_reply_send_disabled';`);
    const inq = insertInquiry(`missing-flag+${stamp}@nexestate.local`);
    const reply = await createQueuedReply(ownerS.client, inq);
    const before = mockAttemptCount(since);
    const res = await edgePost(ownerS.token, { replyId: reply.id });
    assert(res.status === 503 && res.json?.error === 'support_reply_send_disabled', JSON.stringify(res));
    const after = mockAttemptCount(since);
    assert(after === before, 'missing flag must not call provider');
    psql(`
INSERT INTO public.support_runtime_flags (key, value)
VALUES ('support_reply_send_disabled', 'false')
ON CONFLICT (key) DO UPDATE SET value = 'false', updated_at = now();
`);
    record('edge_kill_switch_missing_flag_fail_closed', 'PASS', `status=${res.status}`);
  }

  // Production mock refusal — static source check (cannot point local edge at prod URL here)
  {
    const src = readFileSync(join(ROOT, 'supabase/functions/admin-reply-inquiry/index.ts'), 'utf8');
    assert(src.includes('isProductionSupabaseUrl'), 'prod host guard present');
    assert(src.includes("explicit === 'mock'") && src.includes('return \'disabled\''), 'mock disabled on prod');
    record('mock_blocked_on_production_hosts', 'PASS', 'source invariant');
  }

  const totalMock = mockAttemptCount(since);
  const report = {
    at: new Date().toISOString(),
    target: { api: API, edge: EDGE, production: false },
    note_mockSendCountTotal_previous_file:
      'LOCAL_HARDENING_QA_RESULTS.json mockSendCountTotal was 0 because the DB-level script reset mockSendCount=0 in each block and wrote the final variable after blocks that ended at 0. Per-scenario mock_sends in that file remain valid. This Edge HTTP report uses cumulative DB measurements in support_reply_provider_attempts.',
    mockAttemptsSinceRunStart: totalMock,
    aclMatrix: matrix,
    results,
  };
  mkdirSync(join(ROOT, 'docs/comms-audit/release-artifacts/sprint-c1'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(report, null, 2));
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(JSON.stringify({ summary: failed.length ? 'FAIL' : 'PASS', failed: failed.length, mockAttemptsSinceRunStart: totalMock }));
  return failed.length;
  } finally {
    if (priorOwner) {
      try {
        psql(`
UPDATE public.platform_owner_principal
SET user_id = '${priorOwner}'::uuid, updated_at = now()
WHERE id = true;
`);
        record('owner_principal_restored', 'PASS', priorOwner);
      } catch (e) {
        record('owner_principal_restored', 'FAIL', e.message || String(e));
      }
    }
    psql(`UPDATE public.support_runtime_flags SET value='false', updated_at=now()
          WHERE key='support_reply_send_disabled';`);
  }
}

main()
  .then((failed) => process.exit(failed ? 1 : 0))
  .catch((err) => {
    console.error(err);
    record('fatal', 'FAIL', err.message || String(err));
    try {
      writeFileSync(OUT, JSON.stringify({ results, error: String(err) }, null, 2));
    } catch {
      /* ignore */
    }
    process.exit(1);
  });
