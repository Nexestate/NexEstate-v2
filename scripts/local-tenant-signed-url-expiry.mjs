#!/usr/bin/env node
/** PR #37 — signed URL with 1s expiry should fail download after wait. */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';

async function main() {
  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = `url-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({ email, password: pw, options: { data: { role: 'broker' } } });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;
  const { data: prop } = await broker
    .from('properties')
    .insert({ title: 'URL', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  const { data: ten } = await admin.from('tenants').insert({ manager_id: brokerId, full_name: 'U', phone: `059${suffix}` }).select('id').single();
  const path = `${brokerId}/${prop.id}/${ten.id}/id-doc/x.png`;
  const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  await broker.storage.from('tenant-documents').upload(path, png, { upsert: true });
  const { data: signed } = await broker.storage.from('tenant-documents').createSignedUrl(path, 1);
  await new Promise((r) => setTimeout(r, 2500));
  const res = await fetch(signed.signedUrl);
  const pass = !res.ok;
  console.log(JSON.stringify({ test: 'signed_url_expiry', pass, status: res.status }, null, 2));
  process.exitCode = pass ? 0 : 1;
}

main();