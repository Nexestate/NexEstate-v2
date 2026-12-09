#!/usr/bin/env node
/**
 * Local-only: tenant messaging RPC + Edge Function (mock provider).
 * Requires local stack (127.0.0.1:54421), DRAFT_20261209180000 applied, `supabase functions serve`.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing to run against non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

async function userClient(label, role) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: label, role },
  });
  if (error) throw error;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client, token: si.data.session.access_token };
}

async function invokeSend(token, batchId, retryFailed = false) {
  const res = await fetch(`${LOCAL_API_URL}/functions/v1/send-tenant-messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: LOCAL_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, retryFailed }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const rpcArgs = (key, tenantIds, channel = 'email') => ({
  p_idempotency_key: key,
  p_property_id: null,
  p_tenant_ids: tenantIds,
  p_channel: channel,
  p_template_key: 'custom',
  p_subject: 'בדיקה',
  p_body: 'שלום {{name}}, הודעת בדיקה מקומית.',
});

async function run() {
  const a = await userClient('msg-broker-a', 'broker');
  const b = await userClient('msg-broker-b', 'broker');

  const { data: tenants, error: tErr } = await admin
    .from('tenants')
    .insert([
      { manager_id: a.id, full_name: `QA Tenant OK ${suffix}`, email: `ok-${suffix}@test.local` },
      { manager_id: a.id, full_name: `QA Tenant Fail ${suffix}`, email: `x+fail-${suffix}@test.local` },
      { manager_id: a.id, full_name: `QA Tenant NoEmail ${suffix}` },
      { manager_id: b.id, full_name: `QA Tenant Other ${suffix}`, email: `other-${suffix}@test.local` },
    ])
    .select('id, manager_id');
  if (tErr) throw tErr;
  const [ok, fail, noEmail, other] = tenants.map((t) => t.id);

  const key = `qa-${suffix}-1`;
  const first = await a.client.rpc('create_tenant_message_batch', rpcArgs(key, [ok, fail, noEmail, ok]));
  check('create_batch_owner', !first.error && !!first.data, first.error?.message);
  const batchId = first.data;

  const again = await a.client.rpc('create_tenant_message_batch', rpcArgs(key, [ok]));
  check('idempotent_same_key_same_batch', again.data === batchId);

  const { data: recRows } = await a.client.from('tenant_message_recipients').select('tenant_id, status').eq('batch_id', batchId);
  check('duplicate_tenant_ids_deduped', recRows?.length === 3, `rows=${recRows?.length}`);
  check('missing_email_skipped', recRows?.find((r) => r.tenant_id === noEmail)?.status === 'skipped');

  const foreign = await a.client.rpc('create_tenant_message_batch', rpcArgs(`qa-${suffix}-2`, [ok, other]));
  check('foreign_tenant_rejected', foreign.error?.message?.includes('tenant_not_permitted'), foreign.error?.message);

  const bRead = await b.client.from('tenant_message_batches').select('id').eq('id', batchId);
  check('other_broker_cannot_read_batch', (bRead.data ?? []).length === 0);
  const bRecipients = await b.client.from('tenant_message_recipients').select('id').eq('batch_id', batchId);
  check('other_broker_cannot_read_recipients', (bRecipients.data ?? []).length === 0);

  const directInsert = await a.client
    .from('tenant_message_batches')
    .insert({ manager_id: a.id, idempotency_key: `qa-${suffix}-direct`, channel: 'email', subject: 'x', body: 'x' });
  check('direct_insert_blocked', !!directInsert.error);
  const directUpdate = await a.client.from('tenant_message_batches').update({ status: 'sent' }).eq('id', batchId).select('id');
  check('direct_update_blocked', !!directUpdate.error || (directUpdate.data ?? []).length === 0);

  const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const anonRpc = await anon.rpc('create_tenant_message_batch', rpcArgs(`qa-${suffix}-anon`, [ok]));
  check('anon_rpc_blocked', !!anonRpc.error);

  const bSend = await invokeSend(b.token, batchId);
  check('other_broker_send_404', bSend.status === 404, `status=${bSend.status}`);
  const noAuth = await invokeSend('', batchId);
  check('edge_requires_auth', noAuth.status === 401, `status=${noAuth.status}`);

  const [s1, s2] = await Promise.all([invokeSend(a.token, batchId), invokeSend(a.token, batchId)]);
  const processed = [s1, s2].filter((s) => s.status === 200 && !s.body.alreadyProcessed);
  check('parallel_send_single_claim', processed.length === 1, JSON.stringify([s1.body, s2.body]));

  const { data: batch } = await admin.from('tenant_message_batches').select('*').eq('id', batchId).single();
  check('partial_status', batch.status === 'partial', batch.status);
  check('counts', batch.sent_count === 1 && batch.failed_count === 1 && batch.skipped_count === 1, JSON.stringify(batch));
  check('provider_mock', batch.provider === 'mock', batch.provider);

  const { data: afterRecipients } = await admin
    .from('tenant_message_recipients')
    .select('tenant_id, status, attempts, provider_message_id')
    .eq('batch_id', batchId);
  const okRow = afterRecipients.find((r) => r.tenant_id === ok);
  check('sent_recipient_has_provider_id', okRow.status === 'sent' && okRow.provider_message_id?.startsWith('mock_'));

  const duplicateCall = await invokeSend(a.token, batchId);
  check('repeat_call_without_retry_is_noop', duplicateCall.body.alreadyProcessed === true, JSON.stringify(duplicateCall.body));

  const retry = await invokeSend(a.token, batchId, true);
  const { data: afterRetry } = await admin
    .from('tenant_message_recipients')
    .select('tenant_id, attempts')
    .eq('batch_id', batchId);
  const attemptsOf = (id) => afterRetry.find((r) => r.tenant_id === id)?.attempts;
  check(
    'retry_only_failed_recipients',
    retry.status === 200 && attemptsOf(ok) === 1 && attemptsOf(fail) === 2,
    `ok=${attemptsOf(ok)} fail=${attemptsOf(fail)}`,
  );

  const inApp = await a.client.rpc('create_tenant_message_batch', rpcArgs(`qa-${suffix}-inapp`, [ok, noEmail], 'in_app'));
  const { data: inAppBatch } = await admin.from('tenant_message_batches').select('status, sent_count').eq('id', inApp.data).single();
  check('in_app_recorded_as_sent', inAppBatch?.status === 'sent' && inAppBatch.sent_count === 2, JSON.stringify(inAppBatch));

  await admin.from('tenants').delete().in('id', [ok, fail, noEmail, other]);
  await admin.from('tenant_message_batches').delete().in('manager_id', [a.id, b.id]);
  await admin.auth.admin.deleteUser(a.id);
  await admin.auth.admin.deleteUser(b.id);

  console.table(results);
  const failed = Object.values(results).filter((v) => v !== 'PASS').length;
  console.log(`${Object.keys(results).length - failed}/${Object.keys(results).length} PASS`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
