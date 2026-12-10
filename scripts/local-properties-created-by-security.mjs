#!/usr/bin/env node
/**
 * Local-only: verify properties insert guard + RLS (NexEstate 127.0.0.1 only).
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LOCAL_URL)) {
  console.error('Refusing non-local URL');
  process.exit(1);
}

const tag = randomBytes(3).toString('hex');
const pass = (name) => console.log(`PASS  ${name}`);
const fail = (name, detail) => {
  console.error(`FAIL  ${name}`, detail ?? '');
  process.exitCode = 1;
};

async function signupBroker(suffix) {
  const email = `sec-broker-${suffix}@test.local`;
  const password = 'LocalTest!2026Aa';
  const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });
  const anon = createClient(LOCAL_URL, ANON, { auth: { persistSession: false } });
  const { data: su, error: se } = await anon.auth.signUp({
    email,
    password,
    options: { data: { full_name: `Broker ${suffix}`, role: 'broker' } },
  });
  if (se) throw se;
  const id = su.user.id;
  await admin.from('profiles').upsert({ id, email, full_name: `Broker ${suffix}`, role: 'broker' });
  await anon.auth.signInWithPassword({ email, password });
  return { anon, id, email };
}

const a = await signupBroker(`a-${tag}`);
const b = await signupBroker(`b-${tag}`);

const spoofBroker = await a.anon.from('properties').insert({
  title: `spoof broker ${tag}`,
  city: 'x',
  address: 'x',
  kind: 'apartment',
  status: 'for_sale',
  visibility: 'private',
  price: 1,
  broker_id: b.id,
  owner_id: a.id,
});
if (spoofBroker.error) pass('reject_spoof_broker_id');
else fail('reject_spoof_broker_id', 'insert succeeded');

const spoofOwner = await a.anon.from('properties').insert({
  title: `spoof owner ${tag}`,
  city: 'x',
  address: 'x',
  kind: 'apartment',
  status: 'for_sale',
  visibility: 'private',
  price: 1,
  broker_id: a.id,
  owner_id: b.id,
});
if (spoofOwner.error) pass('reject_spoof_owner_id');
else fail('reject_spoof_owner_id', 'insert succeeded');

const legit = await a.anon.from('properties').insert({
  title: `legit ${tag}`,
  city: 'תל אביב',
  address: '1',
  kind: 'apartment',
  status: 'for_sale',
  visibility: 'private',
  price: 100,
  broker_id: a.id,
}).select('id, created_by, broker_id, owner_id').single();
if (legit.error) fail('legit_insert', legit.error.message);
else if (legit.data.created_by === a.id && legit.data.broker_id === a.id) pass('legit_stamps_session_user');
else fail('legit_stamps_session_user', legit.data);

const foreignListing = await b.anon.from('marketing_listings').insert({
  property_id: legit.data.id,
  listing_type: 'sale',
  lifecycle_status: 'draft',
  title: 'hack',
  created_by: b.id,
});
if (foreignListing.error) pass('reject_foreign_listing_on_others_property');
else fail('reject_foreign_listing_on_others_property');

const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });
const { count: propCount } = await admin
  .from('properties')
  .select('id', { count: 'exact', head: true })
  .ilike('title', `%${tag}%`);
if ((propCount ?? 0) === 1) pass('no_duplicate_property_on_spoof_attempts');
else fail('no_duplicate_property_on_spoof_attempts', `count=${propCount}`);

console.log('\nSecurity probe done (local only).');