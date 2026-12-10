#!/usr/bin/env node
/**
 * Phase 10 Wave A — בדיקות Storage / RLS / מכסות סרטוני מודעה (local stack בלבד).
 * דורש: node scripts/local-db-full-bootstrap.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(__dirname, '..', 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

async function ensureProfile(userId, email, fullName) {
  await admin.from('profiles').upsert({
    id: userId,
    email,
    full_name: fullName,
    role: 'broker',
  });
}

async function brokerUser(label) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: label, role: 'broker' },
  });
  if (error) throw error;
  await ensureProfile(data.user.id, email, label);
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

function tinyMp4Buffer() {
  if (existsSync(FIXTURE)) return readFileSync(FIXTURE);
  return Buffer.from(
    'AAAAHGZ0eXBtcDQyAAAAAWlzb21tcDQyAAACbGZyZWUAAAAAAAAAAAAAAAAAAAAgZGF0YQAAAAA=',
    'base64',
  );
}

async function createPublishedListing(ownerClient, ownerId) {
  const { data: prop, error: pErr } = await ownerClient
    .from('properties')
    .insert({
      title: `VidSec ${suffix}`,
      address: '1',
      city: 'תל אביב',
      broker_id: ownerId,
      owner_id: ownerId,
      price: 1,
      visibility: 'private',
    })
    .select('id')
    .single();
  if (pErr || !prop) throw pErr ?? new Error('property insert failed');
  const { data: unit, error: uErr } = await ownerClient
    .from('property_units')
    .insert({
      property_id: prop.id,
      unit_number: `u-${suffix}`,
      unit_status: 'available',
    })
    .select('id')
    .single();
  if (uErr || !unit) throw uErr ?? new Error('unit insert failed');
  const { data: listing, error: lErr } = await ownerClient
    .from('marketing_listings')
    .insert({
      property_id: prop.id,
      unit_id: unit.id,
      listing_type: 'rent',
      title: `Listing ${suffix}`,
      lifecycle_status: 'draft',
      marketing_city: 'תל אביב',
      created_by: ownerId,
    })
    .select('id')
    .single();
  if (lErr || !listing) throw lErr ?? new Error('listing insert failed');
  const { error: pubErr } = await ownerClient
    .from('marketing_listings')
    .update({ lifecycle_status: 'published' })
    .eq('id', listing.id);
  if (pubErr) throw pubErr;
  return { listingId: listing.id, propertyId: prop.id };
}

async function uploadVideoRow(client, listingId, path, status = 'ready') {
  return client.from('marketing_listing_videos').insert({
    listing_id: listingId,
    storage_path: path,
    status,
    video_role: 'vertical',
    sort_order: 0,
    file_size_bytes: tinyMp4Buffer().length,
    mime_type: 'video/mp4',
  });
}

async function run() {
  const owner = await brokerUser('vid-owner');
  const other = await brokerUser('vid-other');
  const buf = tinyMp4Buffer();

  const { listingId, propertyId } = await createPublishedListing(owner.client, owner.id);
  const { data: draftUnit } = await owner.client
    .from('property_units')
    .insert({
      property_id: propertyId,
      unit_number: `draft-${suffix}`,
      unit_status: 'available',
    })
    .select('id')
    .single();
  const { data: draftListing } = await owner.client
    .from('marketing_listings')
    .insert({
      property_id: propertyId,
      unit_id: draftUnit.id,
      listing_type: 'rent',
      title: 'draft-only',
      lifecycle_status: 'draft',
      marketing_city: 'חיפה',
      created_by: owner.id,
    })
    .select('id')
    .single();

  const storagePath = `${listingId}/sec-${suffix}.mp4`;
  const { error: stUp } = await owner.client.storage
    .from('marketing-listing-videos')
    .upload(storagePath, buf, { contentType: 'video/mp4', upsert: false });
  check('owner_upload_storage', !stUp, stUp?.message ?? '');

  await uploadVideoRow(owner.client, listingId, storagePath);

  const anonRead = await anon.storage.from('marketing-listing-videos').download(storagePath);
  check('anon_read_published_storage', !anonRead.error, anonRead.error?.message ?? '');

  const otherPath = `${listingId}/other-${suffix}.mp4`;
  const { error: otherUp } = await other.client.storage
    .from('marketing-listing-videos')
    .upload(otherPath, buf, { contentType: 'video/mp4' });
  check('other_broker_storage_denied', Boolean(otherUp), otherUp?.message ?? 'allowed wrongly');

  await owner.client
    .from('marketing_listings')
    .update({ lifecycle_status: 'paused' })
    .eq('id', listingId);
  const { error: anonPaused } = await anon.storage.from('marketing-listing-videos').download(storagePath);
  check('anon_blocked_when_paused', Boolean(anonPaused), 'still readable');

  await owner.client
    .from('marketing_listings')
    .update({ lifecycle_status: 'published' })
    .eq('id', listingId);

  let limitHit = false;
  for (let i = 0; i < 4; i++) {
    const p = `${listingId}/cap-${i}-${suffix}.mp4`;
    await owner.client.storage.from('marketing-listing-videos').upload(p, buf, {
      contentType: 'video/mp4',
      upsert: true,
    });
    const { error } = await uploadVideoRow(owner.client, listingId, p);
    if (error?.message?.includes('marketing_video_limit') || error?.code === '23514') {
      limitHit = true;
      break;
    }
  }
  check('max_three_videos_enforced', limitHit, 'no limit error');

  const { data: signed } = await owner.client.storage
    .from('marketing-listing-videos')
    .createSignedUrl(storagePath, 1);
  check('signed_url_created', Boolean(signed?.signedUrl));
  await new Promise((r) => setTimeout(r, 1500));
  if (signed?.signedUrl) {
    const res = await fetch(signed.signedUrl);
    check('signed_url_expires', res.status === 403 || res.status === 400 || !res.ok, `status ${res.status}`);
  }

  await owner.client.rpc('record_marketing_listing_event', {
    p_listing_id: listingId,
    p_event_type: 'listing_view',
    p_session_key: `sess-${suffix}`,
    p_metadata: {},
  });
  await owner.client.rpc('record_marketing_listing_event', {
    p_listing_id: listingId,
    p_event_type: 'video_start',
    p_session_key: `sess-${suffix}`,
    p_metadata: {},
  });
  await owner.client.rpc('record_marketing_listing_event', {
    p_listing_id: listingId,
    p_event_type: 'video_start',
    p_session_key: `sess-${suffix}`,
    p_metadata: {},
  });
  const { count: evCount } = await admin
    .from('marketing_listing_events')
    .select('*', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .eq('event_type', 'video_start');
  check('video_start_not_deduped_24h', (evCount ?? 0) >= 2, `count=${evCount}`);

  const { data: evOther } = await other.client
    .from('marketing_listing_events')
    .select('id')
    .eq('listing_id', listingId)
    .limit(1);
  check('other_broker_events_denied', (evOther ?? []).length === 0);

  if (draftListing?.id) {
    await owner.client.rpc('revoke_marketing_listing_videos', { p_listing_id: draftListing.id });
  }

  console.log(JSON.stringify(results, null, 2));
  const failed = Object.entries(results).filter(([, v]) => v.startsWith('FAIL'));
  process.exit(failed.length ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});