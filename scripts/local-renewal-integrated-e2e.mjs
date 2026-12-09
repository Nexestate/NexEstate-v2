#!/usr/bin/env node
/**
 * Local E2E: renewal (atomic RPC) → finance copy → signing → vault row (synthetic).
 * Requires: bootstrap DB, finance drafts through 33300, schema signing_links, optional Edge serve.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) process.exit(1);

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (n, ok, d = '') => {
  results[n] = ok ? 'PASS' : `FAIL ${d}`;
};

async function broker() {
  const email = `renew-broker-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Renew Broker', role: 'broker' },
  });
  if (error) throw error;
  const uid = data.user.id;
  await admin.from('profiles').upsert({
    id: uid,
    email,
    full_name: 'Renew Broker',
    role: 'broker',
  });
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });
  return { id: uid, client, email };
}

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function main() {
  const b = await broker();

  const propRes = await admin
    .from('properties')
    .insert({
      title: `Renew Prop ${suffix}`,
      address: 'רחוב 1',
      city: 'תל אביב',
      broker_id: b.id,
      owner_id: b.id,
      price: 1,
      visibility: 'private',
    })
    .select('id')
    .single();
  if (propRes.error) throw propRes.error;
  const prop = propRes.data;

  const unitRes = await admin
    .from('property_units')
    .insert({
      property_id: prop.id,
      broker_id: b.id,
      unit_number: `U${suffix}`,
      unit_status: 'occupied',
      monthly_rent: 4000,
    })
    .select('id')
    .single();
  if (unitRes.error) throw unitRes.error;
  const unit = unitRes.data;

  const tenantRes = await admin
    .from('tenants')
    .insert({
      manager_id: b.id,
      full_name: `שוכר ${suffix}`,
      phone: '0501112233',
      email: `t-${suffix}@test.local`,
      status: 'active',
    })
    .select('id')
    .single();
  if (tenantRes.error) throw tenantRes.error;
  const tenant = tenantRes.data;

  const start = '2025-01-01';
  const end = '2025-12-31';
  const { data: lease } = await admin
    .from('leases')
    .insert({
      manager_id: b.id,
      property_id: prop.id,
      unit_id: unit.id,
      tenant_id: tenant.id,
      start_date: start,
      end_date: end,
      monthly_rent: 4000,
      is_active: true,
    })
    .select('id')
    .single();

  const { data: cat } = await admin
    .from('charge_catalog_items')
    .insert({ manager_id: b.id, label: `חניה ${suffix}`, default_amount: 200, category: 'parking' })
    .select('id')
    .single();

  await admin.from('lease_ancillary_subscriptions').insert({
    manager_id: b.id,
    lease_id: lease.id,
    catalog_item_id: cat.id,
    billing_day: 1,
    is_active: true,
  });

  const renewStart = '2026-01-01';
  const renewEnd = '2026-12-31';
  const idem = `renew:${lease.id}:${renewStart}:${renewEnd}`;

  const rpc1 = await b.client.rpc('renew_lease_with_finance_atomic', {
    p_previous_lease_id: lease.id,
    p_start_date: renewStart,
    p_end_date: renewEnd,
    p_monthly_rent: 4200,
    p_close_previous: true,
    p_copy_finance: true,
    p_idempotency_key: idem,
  });
  check('atomic_renew_rpc', !rpc1.error && rpc1.data, rpc1.error?.message ?? 'no id');
  const newId = rpc1.data;

  const rpc2 = await b.client.rpc('renew_lease_with_finance_atomic', {
    p_previous_lease_id: lease.id,
    p_start_date: renewStart,
    p_end_date: renewEnd,
    p_monthly_rent: 4200,
    p_close_previous: true,
    p_copy_finance: true,
    p_idempotency_key: idem,
  });
  check('idempotent_retry', !rpc2.error && rpc2.data === newId, rpc2.error?.message);

  const { count: subCount } = await admin
    .from('lease_ancillary_subscriptions')
    .select('*', { count: 'exact', head: true })
    .eq('lease_id', newId)
    .eq('is_active', true);
  check('finance_ancillary_copied', subCount === 1, String(subCount));

  const { data: oldLease } = await admin.from('leases').select('is_active').eq('id', lease.id).single();
  check('previous_closed', oldLease?.is_active === false);

  const token = `renew-sign-${suffix}`;
  const linkRes = await admin
    .from('signing_links')
    .insert({
      token,
      broker_id: b.id,
      client_name: `שוכר ${suffix}`,
      client_phone: '0501112233',
      status: 'pending',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      property_id: prop.id,
    })
    .select('id')
    .single();
  if (linkRes.error) throw linkRes.error;
  const link = linkRes.data;

  const sess = await b.client.auth.getSession();
  const signRes = await fetch(`${LOCAL_API_URL}/functions/v1/complete-signing`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sess.data.session?.access_token}`,
    },
    body: JSON.stringify({
      token,
      client_name: `שוכר ${suffix}`,
      client_phone: '0501112233',
      signature_data: png,
    }),
  });
  const signBody = await signRes.json();
  check('signing_200', signRes.status === 200, String(signRes.status));
  check('signature_saved', signBody.signature_saved === true);

  const { data: signedRow } = await admin
    .from('signing_links')
    .select('status, pdf_url')
    .eq('id', link.id)
    .single();
  check('row_signed', signedRow?.status === 'signed');

  const { data: chargesBefore } = await admin
    .from('billing_charges')
    .select('id', { count: 'exact' })
    .eq('lease_id', newId);
  const gen = await b.client.rpc('finance_generate_rent_charges', {
    p_lease_id: newId,
    p_from: '2026-01-01',
    p_to: '2026-01-31',
  });
  const gen2 = await b.client.rpc('finance_generate_rent_charges', {
    p_lease_id: newId,
    p_from: '2026-01-01',
    p_to: '2026-01-31',
  });
  check('rent_generate', !gen.error, gen.error?.message);
  check('rent_idempotent', !gen2.error, gen2.error?.message);
  const { count: chargeCount } = await admin
    .from('billing_charges')
    .select('*', { count: 'exact', head: true })
    .eq('lease_id', newId)
    .neq('status', 'void');
  check('no_duplicate_charges', chargeCount === 1, `count=${chargeCount} before=${chargesBefore?.length}`);

  await admin.from('signing_links').delete().eq('id', link.id);
  await admin.auth.admin.deleteUser(b.id);
}

main()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}${v === 'PASS' ? '' : `  ${v}`}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });