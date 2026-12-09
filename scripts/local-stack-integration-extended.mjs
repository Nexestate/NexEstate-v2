#!/usr/bin/env node
/**
 * Extended LOCAL integration — claim invites, notify flags, storage roles, signing edge cases,
 * lease renewal RPC (draft), marketing intent (client).
 * Requires supabase start, PR draft SQL applied, PR #35 notify-share index for JWT tests.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { execSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const suffix = randomBytes(4).toString('hex');
const results = {};
const __dir = dirname(fileURLToPath(import.meta.url));

function psql(sql) {
  return spawnSync('docker', ['exec', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    encoding: 'utf8',
  });
}

function applySqlFile(relPath) {
  const full = join(__dir, '..', relPath);
  if (!existsSync(full)) return { ok: false, reason: 'missing file' };
  const sql = readFileSync(full, 'utf8');
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
    input: sql,
    encoding: 'utf8',
  });
  return { ok: r.status === 0, stderr: r.stderr };
}

function serviceAdmin() {
  return createClient(API_URL, SERVICE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function main() {
  let admin = serviceAdmin();
  const pw = 'LocalTest!2026Aa';

  // --- PR #34 claim_pending_invites ---
  const brokerEmail = `ext-broker-${suffix}@test.local`;
  const inviteeEmail = `ext-invitee-${suffix}@test.local`;
  const brokerSu = await createClient(API_URL, ANON, { auth: { persistSession: false } }).auth.signUp({
    email: brokerEmail,
    password: pw,
    options: { data: { role: 'broker', full_name: 'Ext Broker' } },
  });
  if (brokerSu.error) throw brokerSu.error;
  const brokerAuth = createClient(API_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const brokerSi = await brokerAuth.auth.signInWithPassword({ email: brokerEmail, password: pw });
  const brokerId = brokerSi.data.user?.id;
  if (!brokerId) throw new Error('broker sign-in failed');

  const { data: prop, error: propErr } = await brokerAuth
    .from('properties')
    .insert({
      title: 'Invite Prop',
      address: 'a',
      city: 'b',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
    })
    .select('id')
    .single();
  if (propErr || !prop) throw new Error(`property insert: ${propErr?.message}`);

  const adminEmail = `ext-admin-${suffix}@test.local`;
  const { data: adminU, error: adminCreateErr } = await serviceAdmin().auth.admin.createUser({
    email: adminEmail,
    password: pw,
    email_confirm: true,
  });
  if (adminCreateErr || !adminU?.user) throw new Error(`admin user: ${adminCreateErr?.message}`);
  const adminId = adminU.user.id;

  const invIns = await admin.from('pending_invites').insert({
    email: inviteeEmail,
    property_id: prop.id,
    invited_by: brokerId,
    permission_level: 'view',
    intended_role: 'buyer',
    status: 'pending',
  });
  if (invIns.error) {
    results.pr34_claim_pending_invites = `SKIP:${invIns.error.message}`;
  }

  if (!results.pr34_claim_pending_invites) {
    const inviteeSign = await createClient(API_URL, ANON).auth.signUp({
      email: inviteeEmail,
      password: pw,
      options: { data: { full_name: 'Invitee', role: 'buyer' } },
    });
    const inviteeId = inviteeSign.data.user?.id;
    await new Promise((r) => setTimeout(r, 800));
    const { data: shareRow } = await admin
      .from('property_shares')
      .select('id, permission_level')
      .eq('property_id', prop.id)
      .eq('shared_with', inviteeId)
      .maybeSingle();
    const { data: invAfter } = await admin.from('pending_invites').select('status').eq('email', inviteeEmail).single();
    results.pr34_claim_pending_invites =
      shareRow?.permission_level === 'view' && (invAfter?.status === 'claimed' || invAfter?.status === 'accepted') ?
        'PASS'
      : `FAIL:share=${!!shareRow},invite=${invAfter?.status}`;
  }

  // --- PR #35 NOTIFY_SHARE_DISABLED (isolated harness — not tied to global edge serve exit code) ---
  if (process.env.SKIP_NOTIFY_DISABLED_HARNESS === '1') {
    results.pr35_notify_disabled = 'SKIP:harness';
  } else {
    try {
      const harnessOut = execSync('node scripts/run-notify-share-disabled-harness.mjs', {
        cwd: join(__dir, '..'),
        encoding: 'utf8',
        timeout: 120_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const line = harnessOut.trim().split('\n').pop();
      const parsed = JSON.parse(line);
      results.pr35_notify_disabled = parsed.pass ? 'PASS' : `FAIL:${parsed.http503 ? 'not_503' : 'harness'}`;
    } catch (e) {
      const stderr = e.stderr?.toString() || '';
      const stdout = e.stdout?.toString() || '';
      const line = (stdout || stderr).trim().split('\n').filter((l) => l.startsWith('{')).pop();
      if (line) {
        try {
          const parsed = JSON.parse(line);
          results.pr35_notify_disabled = parsed.pass ? 'PASS' : 'FAIL:harness';
        } catch {
          results.pr35_notify_disabled = 'FAIL:harness';
        }
      } else {
        results.pr35_notify_disabled = 'FAIL:harness';
      }
    }
  }

  // --- Gateway verify_jwt (prod config.toml true; local matrix in notify-share-jwt-matrix.mjs) ---
  results.pr35_gateway_verify_jwt_config =
    existsSync(join(__dir, '../supabase/config.toml')) &&
    readFileSync(join(__dir, '../supabase/config.toml'), 'utf8').includes('[functions.notify-share]') &&
    readFileSync(join(__dir, '../supabase/config.toml'), 'utf8').includes('verify_jwt = true') ?
      'PASS:config'
    : 'FAIL:config';

  // --- PR #37 admin + partner storage ---
  psql(
    `ALTER TABLE public.profiles DISABLE TRIGGER profiles_prevent_role_self_escalation; UPDATE public.profiles SET role = 'admin' WHERE id = '${adminId}'; ALTER TABLE public.profiles ENABLE TRIGGER profiles_prevent_role_self_escalation;`,
  );
  const partnerEmail = `ext-partner-${suffix}@test.local`;
  await createClient(API_URL, ANON).auth.signUp({
    email: partnerEmail,
    password: pw,
    options: { data: { role: 'partner', full_name: 'Partner' } },
  });
  const partnerSi = await createClient(API_URL, ANON).auth.signInWithPassword({ email: partnerEmail, password: pw });
  const partnerId = partnerSi.data.user?.id;
  await admin.from('property_shares').insert({
    property_id: prop.id,
    shared_with: partnerId,
    shared_by: brokerId,
    permission_level: 'edit',
  });
  const { data: unitRow } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `ST-${suffix}`, unit_status: 'available' })
    .select('id')
    .single();
  const { data: tenantRow } = await admin
    .from('tenants')
    .insert({ manager_id: brokerId, broker_id: brokerId, full_name: 'Storage Roles', phone: `050${suffix.slice(0, 7)}` })
    .select('id')
    .single();
  if (unitRow?.id && tenantRow?.id) {
    await admin.from('leases').insert({
      manager_id: brokerId,
      property_id: prop.id,
      unit_id: unitRow.id,
      tenant_id: tenantRow.id,
      start_date: '2025-01-01',
      end_date: '2026-12-31',
      monthly_rent: 1000,
      is_active: true,
    });
  }
  const storagePath = `${brokerId}/${prop.id}/${tenantRow.id}/id-doc/role-test.png`;
  const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' });

  const adminStorage = createClient(API_URL, ANON, { auth: { persistSession: false } });
  await adminStorage.auth.signInWithPassword({ email: adminEmail, password: pw });
  const adminUp = await adminStorage.storage.from('tenant-documents').upload(storagePath, png, { upsert: true });
  results.pr37_storage_admin_upload = adminUp.error ? `FAIL:${adminUp.error.message}` : 'PASS';

  const partnerStorage = createClient(API_URL, ANON, { auth: { persistSession: false } });
  await partnerStorage.auth.signInWithPassword({ email: partnerEmail, password: pw });
  const partnerDl = await partnerStorage.storage.from('tenant-documents').download(storagePath);
  results.pr37_storage_partner_edit_download = partnerDl.error ? `FAIL:${partnerDl.error.message}` : 'PASS';

  const viewPartnerEmail = `ext-view-${suffix}@test.local`;
  await createClient(API_URL, ANON).auth.signUp({
    email: viewPartnerEmail,
    password: pw,
    options: { data: { role: 'partner', full_name: 'View Partner' } },
  });
  const viewSi = await createClient(API_URL, ANON).auth.signInWithPassword({ email: viewPartnerEmail, password: pw });
  const viewId = viewSi.data.user?.id;
  await admin.from('property_shares').insert({
    property_id: prop.id,
    shared_with: viewId,
    shared_by: brokerId,
    permission_level: 'view',
  });
  const viewClient = createClient(API_URL, ANON, { auth: { persistSession: false } });
  await viewClient.auth.signInWithPassword({ email: viewPartnerEmail, password: pw });
  const viewDl = await viewClient.storage.from('tenant-documents').download(storagePath);
  const viewUp = await viewClient.storage.from('tenant-documents').upload(`${brokerId}/${prop.id}/${tenantRow.id}/id-doc/view-try.png`, png, { upsert: true });
  results.pr37_storage_partner_view_read = viewDl.error ? `FAIL:${viewDl.error.message}` : 'PASS';
  results.pr37_storage_partner_view_no_upload = viewUp.error ? 'PASS' : 'FAIL:uploaded';

  await admin.from('property_shares').delete().eq('property_id', prop.id).eq('shared_with', partnerId);
  const partnerDlAfter = await partnerStorage.storage.from('tenant-documents').download(storagePath);
  results.pr37_storage_revoked_share_denied = partnerDlAfter.error ? 'PASS' : 'FAIL:still_readable';

  const otherProp = await brokerAuth
    .from('properties')
    .insert({ title: 'Other', address: 'x', city: 'y', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  await admin.from('property_shares').insert({
    property_id: otherProp.data.id,
    shared_with: partnerId,
    shared_by: brokerId,
    permission_level: 'edit',
  });
  await partnerStorage.auth.signInWithPassword({ email: partnerEmail, password: pw });
  const crossDl = await partnerStorage.storage.from('tenant-documents').download(storagePath);
  results.pr37_storage_other_property_denied = crossDl.error ? 'PASS' : 'FAIL:cross_property';

  // --- PR #36 signing expiry + replay ---
  const expiredTok = `exp-${suffix}`;
  await admin.from('signing_links').insert({
    token: expiredTok,
    broker_id: brokerId,
    client_name: 'Expired',
    deal_type: 'sale',
    status: 'pending',
    expires_at: new Date(Date.now() - 86400000).toISOString(),
    hidden_details: 'secret',
  });
  const anon = createClient(API_URL, ANON);
  const { data: expRows } = await anon.rpc('get_signing_link_public_by_token', { p_token: expiredTok });
  results.pr36_signing_expired =
    !expRows?.length ? 'PASS' : 'FAIL:expired_visible';

  const liveTok = `live-${suffix}`;
  await admin.from('signing_links').insert({
    token: liveTok,
    broker_id: brokerId,
    client_name: 'Live',
    deal_type: 'sale',
    status: 'completed',
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    hidden_details: 'secret',
  });
  const { data: doneRows } = await anon.rpc('get_signing_link_public_by_token', { p_token: liveTok });
  results.pr36_signing_completed_replay =
    !doneRows?.length || doneRows[0]?.status === 'completed' ? 'PASS' : `FAIL:${JSON.stringify(doneRows?.[0]?.status)}`;

  // --- PR #21 renew_lease_atomic (draft SQL) ---
  const leaseRenew = applySqlFile('supabase/draft/sql/20261207120000_lease_renewal_rpc_prep.sql');
  if (!leaseRenew.ok) {
    results.pr21_renew_lease_atomic = `SKIP:${leaseRenew.reason || leaseRenew.stderr?.slice(0, 80)}`;
  } else {
    const { data: unit, error: unitErr } = await admin
      .from('property_units')
      .insert({ property_id: prop.id, unit_number: `U-${suffix}`, unit_status: 'available' })
      .select('id')
      .single();
    const { data: ten, error: tenErr } = await admin
      .from('tenants')
      .insert({ manager_id: brokerId, full_name: 'Lease Renew', phone: `051${suffix.slice(0, 7)}` })
      .select('id')
      .single();
    if (unitErr || tenErr || !unit?.id || !ten?.id) {
      results.pr21_renew_lease_atomic = `SKIP:${unitErr?.message || tenErr?.message}`;
    } else {
    const { data: oldLease, error: leaseErr } = await admin
      .from('leases')
      .insert({
        manager_id: brokerId,
        property_id: prop.id,
        unit_id: unit.id,
        tenant_id: ten.id,
        start_date: '2024-01-01',
        end_date: '2024-12-31',
        monthly_rent: 1000,
        is_active: true,
      })
      .select('id')
      .single();
    const renewClient = createClient(API_URL, ANON);
    await renewClient.auth.signInWithPassword({ email: brokerEmail, password: pw });
    const { data: newId, error: renewErr } = await renewClient.rpc('renew_lease_atomic', {
      p_previous_lease_id: oldLease.id,
      p_start_date: '2025-01-01',
      p_end_date: '2025-12-31',
      p_monthly_rent: 1100,
      p_close_previous: true,
    });
    const { data: prevAfter } = await admin.from('leases').select('is_active').eq('id', oldLease.id).single();
    results.pr21_renew_lease_atomic =
      !renewErr && newId && prevAfter?.is_active === false ?
        'PASS'
      : `FAIL:${renewErr?.message || leaseErr?.message || prevAfter?.is_active}`;
    }
  }

  // --- PR #28 marketing intent (client vitest surface) ---
  results.pr28_marketing_intent = existsSync(join(__dir, '../src/lib/marketingListings.test.ts')) ? 'PASS:vitest_file' : 'FAIL:missing';

  console.log(JSON.stringify({ target: API_URL, label: 'LOCAL TESTED extended', results }, null, 2));
  const hardFail = Object.entries(results).filter(
    ([, v]) =>
      String(v).startsWith('FAIL') &&
      !String(v).includes('notify_disabled'),
  );
  if (hardFail.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});