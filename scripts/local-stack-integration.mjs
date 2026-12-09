#!/usr/bin/env node
/**
 * Real local-stack integration (127.0.0.1:54421 Auth API + DB 54422).
 * NOT production. Requires: supabase start, draft SQL applied, Mailpit optional.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const API_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON = process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const suffix = randomBytes(4).toString('hex');
const results = {};

function anonClient(token) {
  const c = createClient(API_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  if (token) c.auth.setSession({ access_token: token, refresh_token: 'x' });
  return c;
}

async function run() {
  const admin = createClient(API_URL, SERVICE, { auth: { persistSession: false } });

  const brokerEmail = `broker-${suffix}@test.local`;
  const buyerEmail = `buyer-${suffix}@test.local`;
  const pw = 'LocalTest!2026Aa';

  // PR #34 — signup + allowlisted role
  const brokerSignup = await anonClient().auth.signUp({
    email: brokerEmail,
    password: pw,
    options: { data: { full_name: 'Broker Local', role: 'broker' } },
  });
  if (brokerSignup.error) throw brokerSignup.error;
  const brokerId = brokerSignup.data.user?.id;
  const brokerToken = brokerSignup.data.session?.access_token;
  const { data: brokerProfile } = await admin.from('profiles').select('role').eq('id', brokerId).single();
  results.pr34_broker_signup_role = brokerProfile?.role === 'broker' ? 'PASS' : `FAIL:${brokerProfile?.role}`;

  const buyerSignup = await anonClient().auth.signUp({
    email: buyerEmail,
    password: pw,
    options: { data: { full_name: 'Buyer Local', role: 'buyer' } },
  });
  if (buyerSignup.error) throw buyerSignup.error;
  const buyerId = buyerSignup.data.user?.id;
  let buyerToken = buyerSignup.data.session?.access_token;
  if (!buyerToken) {
    const si = await anonClient().auth.signInWithPassword({ email: buyerEmail, password: pw });
    buyerToken = si.data.session?.access_token;
  }

  const buyerClient = anonClient(buyerToken);
  await buyerClient.from('profiles').update({ role: 'admin' }).eq('id', buyerId);
  const { data: afterEscalate } = await admin.from('profiles').select('role').eq('id', buyerId).single();
  results.pr34_block_self_admin = afterEscalate?.role === 'buyer' ? 'PASS' : `FAIL:${afterEscalate?.role}`;

  const adminEmail = `admin-${suffix}@test.local`;
  const { data: adminUser, error: adminCreateErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Admin Local' },
  });
  if (adminCreateErr) throw adminCreateErr;
  const adminId = adminUser.user.id;
  spawnSync('docker', [
    'exec',
    'supabase_db_nexestate-v2',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-c',
    `ALTER TABLE public.profiles DISABLE TRIGGER profiles_prevent_role_self_escalation; UPDATE public.profiles SET role = 'admin' WHERE id = '${adminId}'; ALTER TABLE public.profiles ENABLE TRIGGER profiles_prevent_role_self_escalation;`,
  ]);
  const { data: adminProf } = await admin.from('profiles').select('role').eq('id', adminId).single();
  results.pr34_admin_profile = adminProf?.role === 'admin' ? 'PASS' : `FAIL:${adminProf?.role ?? 'missing'}`;
  const adminClient = createClient(API_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const adminSi = await adminClient.auth.signInWithPassword({ email: adminEmail, password: pw });
  const { error: assignErr } = await adminClient.rpc('admin_assign_user_role', {
    p_target: buyerId,
    p_role: 'partner',
  });
  const { data: buyerAfterAdmin } = await admin.from('profiles').select('role').eq('id', buyerId).single();
  results.pr34_admin_assign_rpc =
    !assignErr && buyerAfterAdmin?.role === 'partner' ? 'PASS' : `FAIL:${assignErr?.message || buyerAfterAdmin?.role}`;

  // separation — buyer cannot read broker-only property
  const { data: prop, error: propErr } = await admin
    .from('properties')
    .insert({
      title: 'Local INT Property',
      address: 'Test',
      city: 'Test',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
    })
    .select('id')
    .single();
  if (propErr) throw propErr;
  const { data: leak } = await buyerClient.from('properties').select('id').eq('id', prop.id);
  results.pr34_data_separation = !leak?.length ? 'PASS' : 'FAIL:buyer_saw_property';

  // PR #35 — notify-share (no real email)
  const recipientEmail = `recipient-${suffix}@test.local`;
  await admin.auth.admin.createUser({ email: recipientEmail, password: pw, email_confirm: true });
  const { data: recipientProfile } = await admin.from('profiles').select('id').ilike('email', recipientEmail).single();
  await admin.from('property_shares').insert({
    property_id: prop.id,
    shared_with: recipientProfile.id,
    shared_by: brokerId,
    permission_level: 'view',
  });

  const noJwt = await fetch(`${API_URL}/functions/v1/notify-share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON },
    body: JSON.stringify({
      recipientEmail,
      entityId: prop.id,
      entityName: 'Local INT Property',
      permissionLevel: 'view',
      entityType: 'property',
      sharedByUserId: brokerId,
    }),
  });
  results.pr35_requires_jwt = noJwt.status === 401 ? 'PASS' : `FAIL:${noJwt.status}`;

  const brokerSi = brokerToken
    ? { data: { session: { access_token: brokerToken } } }
    : await anonClient().auth.signInWithPassword({ email: brokerEmail, password: pw });
  const bTok = brokerSi.data.session?.access_token;
  const authorized = await fetch(`${API_URL}/functions/v1/notify-share`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${bTok}`,
    },
    body: JSON.stringify({
      recipientEmail,
      entityId: prop.id,
      entityName: 'Local INT Property',
      permissionLevel: 'view',
      entityType: 'property',
      sharedByUserId: '00000000-0000-0000-0000-000000000099',
    }),
  });
  const authJson = await authorized.json().catch(() => ({}));
  results.pr35_blocks_impersonation = authorized.status === 403 ? 'PASS' : `FAIL:${authorized.status}`;

  const legit = await fetch(`${API_URL}/functions/v1/notify-share`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${bTok}`,
    },
    body: JSON.stringify({
      recipientEmail,
      entityId: prop.id,
      entityName: 'Local INT Property',
      permissionLevel: 'view',
      entityType: 'property',
    }),
  });
  const legitJson = await legit.json().catch(() => ({}));
  results.pr35_authorized_share =
    legit.ok && (legitJson.success === true || legitJson.warning || legitJson.duplicate)
      ? 'PASS'
      : `FAIL:${legit.status}:${JSON.stringify(legitJson).slice(0, 120)}`;

  const dup = await fetch(`${API_URL}/functions/v1/notify-share`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${bTok}`,
    },
    body: JSON.stringify({
      recipientEmail,
      entityId: prop.id,
      entityName: 'Local INT Property',
      permissionLevel: 'view',
      entityType: 'property',
    }),
  });
  const dupJson = await dup.json().catch(() => ({}));
  results.pr35_idempotency = dupJson.duplicate === true ? 'PASS' : `FAIL:${JSON.stringify(dupJson).slice(0, 80)}`;

  // PR #36 — public signing RPC
  const token = `local-int-sign-${suffix}`;
  await admin.from('signing_links').insert({
    token,
    broker_id: brokerId,
    client_name: 'Signer',
    deal_type: 'sale',
    status: 'pending',
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    hidden_details: 'TOP_SECRET',
    show_address_before_signing: false,
  });

  const pub = createClient(API_URL, ANON);
  const { data: pubRows, error: pubErr } = await pub.rpc('get_signing_link_public_by_token', { p_token: token });
  results.pr36_public_rpc = !pubErr && pubRows?.length ? 'PASS' : `FAIL:${pubErr?.message}`;
  const row = Array.isArray(pubRows) ? pubRows[0] : pubRows;
  results.pr36_no_hidden =
    row && row.hidden_details === undefined && row.broker_id === undefined ? 'PASS' : 'FAIL:leaked_fields';
  const { data: fullRows, error: fullErr } = await pub.rpc('get_signing_link_by_token', { p_token: token });
  results.pr36_anon_full_rpc_blocked = fullErr || !fullRows?.length ? 'PASS' : 'FAIL:anon_full_row';

  // PR #37 — storage path
  const { data: tenant } = await admin
    .from('tenants')
    .insert({ manager_id: brokerId, full_name: 'Tenant Doc Test', phone: `050-${suffix}` })
    .select('id')
    .single();
  const path = `${brokerId}/${tenant.id}/id-doc/test.png`;
  const brokerStorageClient = createClient(API_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  await brokerStorageClient.auth.signInWithPassword({ email: brokerEmail, password: pw });
  const uploadUserId = (await brokerStorageClient.auth.getUser()).data.user?.id || brokerId;
  const path2 = `${uploadUserId}/${tenant.id}/id-doc/test.png`;
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const blob = new Blob([png], { type: 'image/png' });
  const up = await brokerStorageClient.storage.from('tenant-documents').upload(path2, blob, { upsert: true });
  results.pr37_upload = up.error ? `FAIL:${up.error.message}` : 'PASS';
  const { data: signed, error: signErr } = await brokerStorageClient.storage
    .from('tenant-documents')
    .createSignedUrl(path2, 60);
  results.pr37_signed_url = signed?.signedUrl && !signErr ? 'PASS' : `FAIL:${signErr?.message}`;

  const otherSi = await anonClient().auth.signInWithPassword({ email: buyerEmail, password: pw });
  const otherClient = anonClient(otherSi.data.session?.access_token);
  const steal = await otherClient.storage.from('tenant-documents').download(path2);
  results.pr37_cross_user_denied = steal.error ? 'PASS' : 'FAIL:downloaded';

  console.log(JSON.stringify({ target: API_URL, results }, null, 2));
  const failed = Object.values(results).some((v) => String(v).startsWith('FAIL'));
  if (failed) process.exitCode = 1;
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
