#!/usr/bin/env node
/** Alias: run as `node scripts/local-public-marketing-rls-v49.mjs` — see docs/QA_LOCAL.md */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

const API_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const suffix = randomBytes(4).toString('hex');
const results = {};

function anonClient(token) {
  const c = createClient(API_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  if (token) c.auth.setSession({ access_token: token, refresh_token: 'x' });
  return c;
}

async function run() {
  const admin = createClient(API_URL, SERVICE, { auth: { persistSession: false } });
  const anon = anonClient();
  const pw = 'LocalTest!2026Aa';
  const brokerEmail = `rls-broker-${suffix}@test.local`;
  const buyerEmail = `rls-buyer-${suffix}@test.local`;

  const brokerSignup = await anonClient().auth.signUp({
    email: brokerEmail,
    password: pw,
    options: { data: { full_name: 'RLS Broker', role: 'broker' } },
  });
  if (brokerSignup.error) throw brokerSignup.error;
  const brokerId = brokerSignup.data.user?.id;
  let brokerToken = brokerSignup.data.session?.access_token;
  if (!brokerToken) {
    const si = await anonClient().auth.signInWithPassword({ email: brokerEmail, password: pw });
    brokerToken = si.data.session?.access_token;
  }
  const broker = anonClient(brokerToken);

  const buyerSignup = await anonClient().auth.signUp({
    email: buyerEmail,
    password: pw,
    options: { data: { full_name: 'RLS Buyer', role: 'buyer' } },
  });
  if (buyerSignup.error) throw buyerSignup.error;
  const buyerId = buyerSignup.data.user?.id;
  let buyerToken = buyerSignup.data.session?.access_token;
  if (!buyerToken) {
    const si = await anonClient().auth.signInWithPassword({ email: buyerEmail, password: pw });
    buyerToken = si.data.session?.access_token;
  }
  const buyer = anonClient(buyerToken);

  const fixture = async (label, row) => {
    const { data, error } = await admin
      .from('properties')
      .insert({
        title: `RLS ${label}`,
        address: 'Test',
        city: 'Test',
        broker_id: brokerId,
        owner_id: brokerId,
        price: 100,
        ...row,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  };

  const publicNoFeatured = await fixture('public_no_featured', {
    visibility: 'public',
    featured: false,
    status: 'for_rent',
  });
  const publicFeatured = await fixture('public_featured', {
    visibility: 'public',
    featured: true,
    status: 'for_rent',
  });
  const privateManaged = await fixture('private_off_market', {
    visibility: 'private',
    featured: false,
    status: 'for_rent',
  });
  const publicWrongStatus = await fixture('public_featured_rented', {
    visibility: 'public',
    featured: true,
    status: 'rented',
  });

  const anonSelect = async (id) => {
    const { data } = await anon.from('properties').select('id').eq('id', id).maybeSingle();
    return data;
  };

  results.anon_uuid_public_without_featured = (await anonSelect(publicNoFeatured)) ? 'FAIL:visible' : 'PASS:blocked';
  results.anon_legitimate_listing =
    (await anonSelect(publicFeatured))?.id === publicFeatured ? 'PASS' : 'FAIL:not_visible';
  results.anon_private_managed = (await anonSelect(privateManaged)) ? 'FAIL:visible' : 'PASS:blocked';
  results.anon_public_featured_non_marketing_status = (await anonSelect(publicWrongStatus))
    ? 'FAIL:visible'
    : 'PASS:blocked';

  await admin.from('property_shares').insert({
    property_id: privateManaged,
    shared_with: buyerId,
    shared_by: brokerId,
    permission_level: 'view',
  });
  const { data: shared } = await buyer.from('properties').select('id').eq('id', privateManaged).maybeSingle();
  results.authenticated_share_private = shared?.id === privateManaged ? 'PASS' : 'FAIL:not_visible';

  const { data: brokerRow } = await broker.from('properties').select('id').eq('id', privateManaged).maybeSingle();
  results.broker_owner_managed = brokerRow?.id === privateManaged ? 'PASS' : 'FAIL:not_visible';

  const { data: anonList } = await anon.from('properties').select('id').limit(500);
  const leakedIds = new Set((anonList ?? []).map((r) => r.id));
  const mustBlock = [publicNoFeatured, privateManaged, publicWrongStatus];
  const leakedFixtures = mustBlock.filter((id) => leakedIds.has(id));
  results.anon_list_blocked_fixtures =
    leakedFixtures.length === 0 ? 'PASS' : `FAIL:leaked:${leakedFixtures.join(',')}`;
  results.anon_list_includes_legitimate = leakedIds.has(publicFeatured) ? 'PASS' : 'FAIL:featured_listing_missing';

  console.log(
    JSON.stringify(
      { target: API_URL, migration: '20261209130000_public_properties_featured_rls', results },
      null,
      2,
    ),
  );
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});