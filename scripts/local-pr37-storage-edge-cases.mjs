#!/usr/bin/env node
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';
const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';
async function main() {
  const results = {};
  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = `edge-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({ email, password: pw, options: { data: { role: 'broker' } } });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;
  const { data: p1 } = await broker.from('properties').insert({ title: 'P1', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 }).select('id').single();
  const { data: p2 } = await broker.from('properties').insert({ title: 'P2', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 }).select('id').single();
  const { data: u1 } = await admin.from('property_units').insert({ property_id: p1.id, unit_number: `E1-${suffix}`, unit_status: 'available' }).select('id').single();
  const { data: u2 } = await admin.from('property_units').insert({ property_id: p2.id, unit_number: `E2-${suffix}`, unit_status: 'available' }).select('id').single();
  const { data: ten } = await admin.from('tenants').insert({ manager_id: brokerId, full_name: 'Multi', phone: `052${suffix}` }).select('id').single();
  await admin.from('leases').insert({ manager_id: brokerId, property_id: p1.id, unit_id: u1.id, tenant_id: ten.id, start_date: '2024-01-01', end_date: '2026-12-31', monthly_rent: 1, is_active: true });
  await admin.from('leases').insert({ manager_id: brokerId, property_id: p2.id, unit_id: u2.id, tenant_id: ten.id, start_date: '2023-01-01', end_date: '2023-12-31', monthly_rent: 1, is_active: false });
  const pathP1 = `${brokerId}/${p1.id}/${ten.id}/id-doc/p1.png`;
  const pathP2 = `${brokerId}/${p2.id}/${ten.id}/id-doc/p2-hist.png`;
  const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  await broker.storage.from('tenant-documents').upload(pathP1, png, { upsert: true });
  await broker.storage.from('tenant-documents').upload(pathP2, png, { upsert: true });
  const partnerEmail = `edge-partner-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({ email: partnerEmail, password: pw, options: { data: { role: 'partner' } } });
  const partner = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await partner.auth.signInWithPassword({ email: partnerEmail, password: pw });
  const partnerId = (await partner.auth.getUser()).data.user?.id;
  await admin.from('property_shares').insert({ property_id: p1.id, shared_with: partnerId, shared_by: brokerId, permission_level: 'view' });
  results.partner_p1 = (await partner.storage.from('tenant-documents').download(pathP1)).error ? 'FAIL' : 'PASS';
  results.partner_denied_p2 = (await partner.storage.from('tenant-documents').download(pathP2)).error ? 'PASS' : 'FAIL';
  results.broker_hist_p2 = (await broker.storage.from('tenant-documents').download(pathP2)).error ? 'FAIL' : 'PASS';
  console.log(JSON.stringify({ results }, null, 2));
  if (Object.values(results).includes('FAIL')) process.exitCode = 1;
}
main();
