#!/usr/bin/env node
/**
 * Regression: has_property_share level semantics across modules (local only).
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
  const owner = await userClient('prop-owner');
  const viewP = await userClient('prop-view');
  const editP = await userClient('prop-edit');
  const adminP = await userClient('prop-admin');

  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: `Share matrix ${suffix}`,
      owner_id: owner.id,
      broker_id: owner.id,
      visibility: 'private',
    })
    .select('id')
    .single();

  await admin.from('property_shares').insert([
    { property_id: prop.id, shared_with: viewP.id, shared_by: owner.id, permission_level: 'view' },
    { property_id: prop.id, shared_with: editP.id, shared_by: owner.id, permission_level: 'edit' },
    { property_id: prop.id, shared_with: adminP.id, shared_by: owner.id, permission_level: 'admin' },
  ]);

  const { data: unit } = await admin
    .from('property_units')
    .insert({
      property_id: prop.id,
      broker_id: owner.id,
      unit_number: `U-${suffix}`,
      unit_type: 'office',
    })
    .select('id')
    .single();

  // Properties
  check('view_reads_property', (await viewP.client.from('properties').select('id').eq('id', prop.id)).data?.length === 1);
  check('edit_reads_property', (await editP.client.from('properties').select('id').eq('id', prop.id)).data?.length === 1);
  const viewUpd = await viewP.client.from('properties').update({ title: 'hack-view' }).eq('id', prop.id).select('id');
  check('view_cannot_update_property', (viewUpd.data ?? []).length === 0);
  const editUpd = await editP.client
    .from('properties')
    .update({ title: `Edited ${suffix}` })
    .eq('id', prop.id)
    .select('id');
  check('edit_can_update_property', (editUpd.data ?? []).length === 1);

  // Units
  check('view_reads_unit', (await viewP.client.from('property_units').select('id').eq('id', unit.id)).data?.length === 1);
  const viewUnitIns = await viewP.client.from('property_units').insert({
    property_id: prop.id,
    broker_id: viewP.id,
    unit_number: `VX-${suffix}`,
    unit_type: 'office',
  });
  check('view_cannot_insert_unit', !!viewUnitIns.error);
  const editUnitIns = await editP.client
    .from('property_units')
    .insert({
      property_id: prop.id,
      broker_id: editP.id,
      unit_number: `EX-${suffix}`,
      unit_type: 'office',
    })
    .select('id')
    .single();
  check('edit_can_insert_unit', !editUnitIns.error);

  // Marketing (edit-only in migration)
  const mktPayload = {
    property_id: prop.id,
    listing_type: 'sale',
    title: `Share QA ${suffix}`,
    lifecycle_status: 'draft',
    created_by: editP.id,
  };
  const mkt = await editP.client.from('marketing_listings').insert(mktPayload).select('id').single();
  check('edit_can_create_marketing', !mkt.error, mkt.error?.message ?? '');
  const viewMktIns = await viewP.client
    .from('marketing_listings')
    .insert({ ...mktPayload, title: `View try ${suffix}`, created_by: viewP.id })
    .select('id');
  check('view_cannot_create_marketing', (viewMktIns.data ?? []).length === 0 || !!viewMktIns.error);

  // Finance (admin share only — from finance shares script)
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
      monthly_rent: 3000,
    })
    .select('id')
    .single();
  const { data: charge } = await admin
    .from('billing_charges')
    .insert({
      manager_id: owner.id,
      property_id: prop.id,
      tenant_id: tenant.id,
      lease_id: lease.id,
      category: 'rent',
      description: 'QA',
      amount: 50,
      frequency: 'one_time',
      due_date: `${year}-02-01`,
    })
    .select('id')
    .single();
  check('edit_no_finance_read', (await editP.client.from('billing_charges').select('id').eq('id', charge.id)).data?.length === 0);
  check('admin_finance_read', (await adminP.client.from('billing_charges').select('id').eq('id', charge.id)).data?.length === 1);

  // Cleanup
  await admin.from('billing_charges').delete().eq('id', charge.id);
  await admin.from('leases').delete().eq('id', lease.id);
  await admin.from('tenants').delete().eq('id', tenant.id);
  if (mkt.data?.id) {
    try {
      await admin.from('marketing_listings').delete().eq('id', mkt.data.id);
    } catch {
      /* ignore */
    }
  }
  await admin.from('property_units').delete().eq('property_id', prop.id);
  await admin.from('property_shares').delete().eq('property_id', prop.id);
  await admin.from('properties').delete().eq('id', prop.id);
  for (const u of [owner, viewP, editP, adminP]) await admin.auth.admin.deleteUser(u.id);
}

run()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });