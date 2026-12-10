#!/usr/bin/env node
/**
 * UI→DB flow for unit marketing_listings on LOCAL Supabase only.
 * Seeds synthetic broker + vacant unit, upserts draft, verifies persistence & auth boundary.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing to run outside local Supabase');
  process.exit(1);
}

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (n, ok, d = '') => {
  results[n] = ok ? 'PASS' : `FAIL ${d}`;
};

async function main() {
  const email = `mkt-broker-${suffix}@test.local`;
  const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Mkt Broker', role: 'broker' },
  });
  if (userErr) throw userErr;
  const brokerId = userRes.user.id;
  await admin.from('profiles').upsert({ id: brokerId, email, full_name: 'Mkt Broker', role: 'broker' });

  const prop = await admin
    .from('properties')
    .insert({
      title: `Mkt Prop ${suffix}`,
      address: 'רחוב QA 1',
      city: 'חיפה',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
      visibility: 'private',
    })
    .select('id')
    .single();
  if (prop.error) throw prop.error;

  const unit = await admin
    .from('property_units')
    .insert({
      property_id: prop.data.id,
      broker_id: brokerId,
      unit_number: `Q${suffix}`,
      unit_status: 'available',
      monthly_rent: 4500,
    })
    .select('id')
    .single();
  if (unit.error) throw unit.error;

  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });

  const title = `QA מודעה סינתטית ${suffix}`;
  const ins = await client
    .from('marketing_listings')
    .insert({
      property_id: prop.data.id,
      unit_id: unit.data.id,
      listing_type: 'rent',
      lifecycle_status: 'draft',
      title,
      description: 'בדיקת UI→DB',
      asking_price: 5000,
      created_by: brokerId,
    })
    .select('id')
    .single();
  check('broker_insert_draft', !ins.error, ins.error?.message);

  const reload = await client
    .from('marketing_listings')
    .select('id, title, lifecycle_status')
    .eq('unit_id', unit.data.id)
    .single();
  check('reload_after_save', reload.data?.title === title);

  await client.auth.signOut();
  const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const blocked = await anon.from('marketing_listings').select('id').limit(1);
  check('anon_blocked', blocked.error?.code === '42501' || blocked.data?.length === 0);

  const otherEmail = `mkt-other-${suffix}@test.local`;
  const other = await admin.auth.admin.createUser({
    email: otherEmail,
    password: pw,
    email_confirm: true,
    user_metadata: { role: 'broker' },
  });
  const otherId = other.data.user.id;
  await admin.from('profiles').upsert({ id: otherId, email: otherEmail, full_name: 'Other', role: 'broker' });
  const otherClient = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await otherClient.auth.signInWithPassword({ email: otherEmail, password: pw });
  const forbidden = await otherClient.from('marketing_listings').select('id').eq('id', ins.data?.id).maybeSingle();
  check('other_broker_no_read', !forbidden.data, forbidden.error?.message);

  await admin.from('marketing_listings').delete().eq('id', ins.data?.id);
  await admin.from('property_units').delete().eq('id', unit.data.id);
  await admin.from('properties').delete().eq('id', prop.data.id);
  await admin.auth.admin.deleteUser(brokerId);
  await admin.auth.admin.deleteUser(otherId);
}

main()
  .then(() => {
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}`);
    const failed = Object.values(results).filter((v) => v !== 'PASS');
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });