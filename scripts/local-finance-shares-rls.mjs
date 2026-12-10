#!/usr/bin/env node
/**
 * Finance + property_shares RLS (local only). Synthetic users only.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

async function userClient(label) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: label, role: 'broker' },
  });
  if (error) throw error;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

async function run() {
  const owner = await userClient('share-owner');
  const viewPartner = await userClient('share-view');
  const editPartner = await userClient('share-edit');
  const adminPartner = await userClient('share-admin');
  const stranger = await userClient('share-stranger');

  const { data: prop } = await admin
    .from('properties')
    .insert({ title: `Share QA ${suffix}`, owner_id: owner.id, broker_id: owner.id })
    .select('id')
    .single();
  const { data: tenant } = await admin.from('tenants').insert({ manager_id: owner.id, full_name: 'T' }).select('id').single();
  const year = new Date().getFullYear();
  const { data: lease } = await admin
    .from('leases')
    .insert({
      property_id: prop.id,
      manager_id: owner.id,
      tenant_id: tenant.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      monthly_rent: 4000,
    })
    .select('id')
    .single();

  await admin.from('property_shares').insert([
    { property_id: prop.id, shared_with: viewPartner.id, shared_by: owner.id, permission_level: 'view' },
    { property_id: prop.id, shared_with: editPartner.id, shared_by: owner.id, permission_level: 'edit' },
    { property_id: prop.id, shared_with: adminPartner.id, shared_by: owner.id, permission_level: 'admin' },
  ]);

  const { data: charge, error: chIns } = await owner.client
    .from('billing_charges')
    .insert({
      manager_id: owner.id,
      property_id: prop.id,
      tenant_id: tenant.id,
      lease_id: lease.id,
      category: 'rent',
      description: 'QA',
      amount: 100,
      frequency: 'one_time',
      due_date: `${year}-02-01`,
    })
    .select('id')
    .single();
  check('owner_insert_charge', !chIns, chIns?.message);

  const ownerSees = await owner.client.from('billing_charges').select('id').eq('id', charge.id);
  check('owner_reads_charge', (ownerSees.data ?? []).length === 1);

  const viewReads = await viewPartner.client.from('billing_charges').select('id').eq('id', charge.id);
  check('view_partner_no_finance_read', (viewReads.data ?? []).length === 0);

  const editReads = await editPartner.client.from('billing_charges').select('id').eq('id', charge.id);
  check('edit_partner_no_finance_read', (editReads.data ?? []).length === 0);

  const adminReads = await adminPartner.client.from('billing_charges').select('id').eq('id', charge.id);
  check('admin_share_partner_reads_charge', (adminReads.data ?? []).length === 1);

  const viewWrite = await viewPartner.client.from('billing_charges').insert({
    manager_id: viewPartner.id,
    property_id: prop.id,
    tenant_id: tenant.id,
    category: 'custom',
    description: 'x',
    amount: 10,
    frequency: 'one_time',
    due_date: `${year}-03-01`,
  });
  check('view_partner_cannot_insert', !!viewWrite.error);

  const editWrite = await editPartner.client.from('billing_charges').insert({
    manager_id: editPartner.id,
    property_id: prop.id,
    tenant_id: tenant.id,
    category: 'custom',
    description: 'x',
    amount: 10,
    frequency: 'one_time',
    due_date: `${year}-03-01`,
  });
  check('edit_partner_cannot_insert_without_manager_id', !!editWrite.error);

  const strangerRead = await stranger.client.from('billing_charges').select('id').eq('id', charge.id);
  check('stranger_no_charge', (strangerRead.data ?? []).length === 0);

  const meter = await owner.client
    .from('property_meters')
    .insert({ manager_id: owner.id, property_id: prop.id, kind: 'water', meter_number: `S-${suffix}` })
    .select('id')
    .single();
  check('owner_meter', !meter.error);
  const viewMeter = await viewPartner.client.from('property_meters').select('id').eq('id', meter.data?.id ?? '');
  check('view_partner_no_meter_read', (viewMeter.data ?? []).length === 0);

  const adminMeter = await adminPartner.client.from('property_meters').select('id').eq('id', meter.data?.id ?? '');
  check('admin_share_partner_reads_meter', (adminMeter.data ?? []).length === 1);
  const viewMeterIns = await viewPartner.client
    .from('property_meters')
    .insert({ manager_id: viewPartner.id, property_id: prop.id, kind: 'water', meter_number: `X-${suffix}` });
  check('view_partner_no_meter_insert', !!viewMeterIns.error);

  await admin.from('property_shares').delete().eq('property_id', prop.id);
  const afterRevoke = await viewPartner.client.from('property_meters').select('id').eq('property_id', prop.id);
  check('after_revoke_share_no_meters', (afterRevoke.data ?? []).length === 0);

  const anonRead = await anon.from('billing_charges').select('id').limit(1);
  check('anon_no_billing', !!anonRead.error || (anonRead.data ?? []).length === 0);

  await admin.from('billing_charges').delete().eq('manager_id', owner.id);
  await admin.from('property_meters').delete().eq('property_id', prop.id);
  await admin.from('leases').delete().eq('id', lease.id);
  await admin.from('tenants').delete().eq('id', tenant.id);
  await admin.from('properties').delete().eq('id', prop.id);
  await admin.auth.admin.deleteUser(owner.id);
  await admin.auth.admin.deleteUser(viewPartner.id);
  await admin.auth.admin.deleteUser(editPartner.id);
  await admin.auth.admin.deleteUser(adminPartner.id);
  await admin.auth.admin.deleteUser(stranger.id);
}

run()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}${v === 'PASS' ? '' : ` — ${v}`}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });