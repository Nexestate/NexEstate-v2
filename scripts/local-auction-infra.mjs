#!/usr/bin/env node
/**
 * Auction infra — local only. LIVE bidding stays disabled in app; DB blocks status=active.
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

async function broker(label) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: label, role: 'broker' },
  });
  if (error) throw error;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });
  return { id: data.user.id, client };
}

async function marketingProperty(brokerId, status) {
  const { data } = await admin
    .from('properties')
    .insert({
      title: `Auction ${suffix}`,
      broker_id: brokerId,
      owner_id: brokerId,
      visibility: 'public',
      featured: true,
      status,
      auction_sale_consent_at: status === 'for_sale' ? new Date().toISOString() : null,
      auction_rent_consent_at: status === 'for_rent' ? new Date().toISOString() : null,
    })
    .select('id')
    .single();
  return data?.id;
}

async function run() {
  const owner = await broker('auc-owner');
  const other = await broker('auc-other');
  const saleId = await marketingProperty(owner.id, 'for_sale');
  const rentId = await marketingProperty(owner.id, 'for_rent');

  const starts = new Date(Date.now() + 3600_000).toISOString();
  const ends = new Date(Date.now() + 7200_000).toISOString();

  const draft = await owner.client.from('auctions').insert({
    title: 'טיוטה',
    creator_id: owner.id,
    property_id: saleId,
    start_price: 1000000,
    starts_at: starts,
    ends_at: ends,
    status: 'draft',
    deal_type: 'sale',
  });
  check('draft_without_publish', !draft.error, draft.error?.message);

  const scheduled = await owner.client.from('auctions').insert({
    title: 'מתוכנן',
    creator_id: owner.id,
    property_id: saleId,
    start_price: 1000000,
    starts_at: starts,
    ends_at: ends,
    status: 'scheduled',
    deal_type: 'sale',
  });
  check('scheduled_with_consent', !scheduled.error, scheduled.error?.message);

  const rentAuction = await owner.client.from('auctions').insert({
    title: 'השכרה',
    creator_id: owner.id,
    property_id: rentId,
    start_price: 5000,
    starts_at: starts,
    ends_at: ends,
    status: 'scheduled',
    deal_type: 'rent',
  });
  check('rent_deal_type', !rentAuction.error, rentAuction.error?.message);

  const wrongDeal = await owner.client.from('auctions').insert({
    title: 'טעות סוג',
    creator_id: owner.id,
    property_id: rentId,
    start_price: 1000000,
    starts_at: starts,
    ends_at: ends,
    status: 'scheduled',
    deal_type: 'sale',
  });
  check('sale_on_rent_listing_blocked', Boolean(wrongDeal.error));

  const stolen = await other.client.from('auctions').insert({
    title: 'גניבה',
    creator_id: other.id,
    property_id: saleId,
    start_price: 1,
    starts_at: starts,
    ends_at: ends,
    status: 'scheduled',
    deal_type: 'sale',
  });
  check('other_broker_cannot_use_property', Boolean(stolen.error));

  const activeTry = await owner.client.from('auctions').insert({
    title: 'חי',
    creator_id: owner.id,
    property_id: saleId,
    start_price: 1000000,
    starts_at: starts,
    ends_at: ends,
    status: 'active',
    deal_type: 'sale',
  });
  check('live_active_blocked_by_trigger', Boolean(activeTry.error));

  console.log(JSON.stringify(results, null, 2));
  process.exit(Object.values(results).some((v) => v !== 'PASS') ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});