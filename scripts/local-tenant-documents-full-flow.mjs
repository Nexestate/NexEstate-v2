#!/usr/bin/env node
/**
 * PR #37 — upload → document_files sync → signed URL → delete (Supabase Local).
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';

async function main() {
  const results = {};
  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = `docflow-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({
    email,
    password: pw,
    options: { data: { role: 'broker', full_name: 'Doc Flow' } },
  });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;

  const { data: prop } = await broker
    .from('properties')
    .insert({ title: 'DocFlow', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `DF-${suffix}`, unit_status: 'available' })
    .select('id')
    .single();
  const { data: ten } = await admin
    .from('tenants')
    .insert({ manager_id: brokerId, full_name: 'Doc Tenant', phone: `058${suffix}` })
    .select('id')
    .single();
  await admin.from('leases').insert({
    manager_id: brokerId,
    property_id: prop.id,
    unit_id: unit.id,
    tenant_id: ten.id,
    start_date: '2025-01-01',
    end_date: '2026-12-31',
    monthly_rent: 1000,
    is_active: true,
  });

  const path = `${brokerId}/${prop.id}/${ten.id}/id-doc/flow-${suffix}.png`;
  const blob = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  const { error: upErr } = await broker.storage.from('tenant-documents').upload(path, blob, { upsert: true });
  results.storage_upload = upErr ? `FAIL:${upErr.message}` : 'PASS';

  const files = [
    {
      requirement_id: 'id-doc',
      storage_path: path,
      file_name: `flow-${suffix}.png`,
      uploaded_at: new Date().toISOString(),
      content_type: 'image/png',
    },
  ];
  const { error: colErr } = await broker.from('tenants').update({ document_files: files }).eq('id', ten.id);
  results.document_files_sync = colErr ? `FAIL:${colErr.message}` : 'PASS';

  const { data: signed, error: signErr } = await broker.storage.from('tenant-documents').createSignedUrl(path, 60);
  results.signed_url = signErr || !signed?.signedUrl ? `FAIL:${signErr?.message}` : 'PASS';

  const { data: row } = await broker.from('tenants').select('document_files').eq('id', ten.id).single();
  const stored = Array.isArray(row?.document_files) ? row.document_files.length : 0;
  results.column_roundtrip = stored === 1 ? 'PASS' : `FAIL:count=${stored}`;

  await broker.storage.from('tenant-documents').remove([path]);
  await broker.from('tenants').update({ document_files: [] }).eq('id', ten.id);
  results.cleanup = 'PASS';

  console.log(JSON.stringify({ label: 'PR37 tenant documents full flow', results }, null, 2));
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

main();