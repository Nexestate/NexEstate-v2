#!/usr/bin/env node
/** PR #21 — renewal RPC: immediate + future start (previous stays active). */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';

async function main() {
  const results = {};
  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = `renew-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({
    email,
    password: pw,
    options: { data: { role: 'broker' } },
  });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;

  const { data: prop } = await broker
    .from('properties')
    .insert({ title: 'Renew E2E', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `R-${suffix}`, unit_status: 'occupied' })
    .select('id')
    .single();
  const { data: ten } = await admin
    .from('tenants')
    .insert({ manager_id: brokerId, full_name: 'Renew Tenant', phone: `057${suffix}` })
    .select('id')
    .single();
  const { data: prev } = await admin
    .from('leases')
    .insert({
      manager_id: brokerId,
      property_id: prop.id,
      unit_id: unit.id,
      tenant_id: ten.id,
      start_date: '2024-01-01',
      end_date: '2025-12-31',
      monthly_rent: 5000,
      include_vat: true,
      vat_rate: 17,
      is_active: true,
    })
    .select('id, is_active')
    .single();

  const { data: newId, error: immErr } = await broker.rpc('renew_lease_atomic', {
    p_previous_lease_id: prev.id,
    p_start_date: '2026-01-01',
    p_end_date: '2026-12-31',
    p_monthly_rent: 5500,
    p_close_previous: true,
    p_include_vat: true,
    p_vat_rate: 18,
  });
  results.immediate_renewal = immErr ? `FAIL:${immErr.message}` : newId ? 'PASS' : 'FAIL:no_id';

  const { data: prevAfter } = await admin.from('leases').select('is_active').eq('id', prev.id).single();
  const { data: newLease } = await admin
    .from('leases')
    .select('monthly_rent, include_vat, vat_rate, is_active')
    .eq('id', newId)
    .single();
  results.prev_closed = prevAfter?.is_active === false ? 'PASS' : 'FAIL';
  results.vat_atomic =
    newLease?.include_vat === true && Number(newLease?.vat_rate) === 18 && Number(newLease?.monthly_rent) === 5500
      ? 'PASS'
      : 'FAIL';

  await admin.from('leases').update({ is_active: false }).eq('id', newId);

  const { data: prev2 } = await admin
    .from('leases')
    .insert({
      manager_id: brokerId,
      property_id: prop.id,
      unit_id: unit.id,
      tenant_id: ten.id,
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      monthly_rent: 5500,
      is_active: true,
    })
    .select('id')
    .single();

  const futureStart = '2027-06-01';
  const { data: futId, error: futErr } = await broker.rpc('renew_lease_atomic', {
    p_previous_lease_id: prev2.id,
    p_start_date: futureStart,
    p_end_date: '2028-05-31',
    p_monthly_rent: 6000,
    p_close_previous: true,
    p_include_vat: false,
    p_vat_rate: null,
  });
  results.future_renewal = futErr ? `FAIL:${futErr.message}` : futId ? 'PASS' : 'FAIL:no_id';
  const { data: activeStill } = await admin.from('leases').select('is_active').eq('id', prev2.id).single();
  const { data: futRow } = await admin.from('leases').select('is_active').eq('id', futId).single();
  results.future_prev_active = activeStill?.is_active === true ? 'PASS' : 'FAIL';
  results.future_new_inactive = futRow?.is_active === false ? 'PASS' : 'FAIL';

  await admin.from('leases').update({ start_date: new Date().toISOString().slice(0, 10) }).eq('id', futId);
  const { data: actCount, error: actErr } = await admin.rpc('activate_due_scheduled_leases');
  results.scheduled_activation =
    actErr ? `FAIL:${actErr.message}` : Number(actCount) >= 1 ? 'PASS' : `FAIL:count=${actCount}`;
  const { data: prev2After } = await admin.from('leases').select('is_active').eq('id', prev2.id).single();
  const { data: futAfter } = await admin.from('leases').select('is_active, renewal_of_lease_id').eq('id', futId).single();
  results.scheduled_prev_closed = prev2After?.is_active === false ? 'PASS' : 'FAIL';
  results.scheduled_new_active = futAfter?.is_active === true ? 'PASS' : 'FAIL';
  results.renewal_link = futAfter?.renewal_of_lease_id === prev2.id ? 'PASS' : 'FAIL';

  console.log(JSON.stringify({ label: 'PR21 lease renewal e2e (RPC)', results }, null, 2));
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

main();