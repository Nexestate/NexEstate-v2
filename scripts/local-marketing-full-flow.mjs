#!/usr/bin/env node
/** PR #28 — draft → cover → publish → synthetic lead (Supabase Local). */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';

async function main() {
  const results = {};
  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = `mkt-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({ email, password: pw, options: { data: { role: 'broker' } } });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;

  const { data: prop } = await broker
    .from('properties')
    .insert({ title: 'Mkt Flow', address: 'a', city: 'TLV', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `M-${suffix}`, unit_status: 'available' })
    .select('id')
    .single();

  const { data: listing, error: insErr } = await broker
    .from('marketing_listings')
    .insert({
      property_id: prop.id,
      unit_id: unit.id,
      listing_type: 'rent',
      lifecycle_status: 'draft',
      title: `Unit ${suffix}`,
      asking_price: 4200,
      description: 'QA marketing only',
    })
    .select('*')
    .single();
  results.draft = insErr ? `FAIL:${insErr.message}` : 'PASS';

  const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  const imgPath = `marketing/${prop.id}/${listing.id}/cover.png`;
  const { error: upErr } = await broker.storage.from('property-images').upload(imgPath, png, { upsert: true });
  if (!upErr) {
    await broker.from('marketing_listings').update({ cover_image_path: imgPath }).eq('id', listing.id);
  }
  results.cover_upload = upErr ? `FAIL:${upErr.message}` : 'PASS';

  const { error: pubErr } = await broker
    .from('marketing_listings')
    .update({ lifecycle_status: 'published', published_at: new Date().toISOString() })
    .eq('id', listing.id);
  results.publish = pubErr ? `FAIL:${pubErr.message}` : 'PASS';

  const { error: leadErr } = await broker.from('leads').insert({
    broker_id: brokerId,
    property_id: prop.id,
    full_name: 'Lead QA',
    phone: `054${suffix}`,
    status: 'new',
    source: 'marketing_listing',
    notes: `[marketing_listing:${listing.id}]`,
  });
  results.synthetic_lead = leadErr ? `FAIL:${leadErr.message}` : 'PASS';

  const { data: pub } = await broker.from('marketing_listings').select('id').eq('lifecycle_status', 'published');
  results.public_count = Array.isArray(pub) && pub.length >= 1 ? 'PASS' : 'FAIL';

  console.log(JSON.stringify({ label: 'PR28 marketing full flow', results }, null, 2));
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

main();