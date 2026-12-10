#!/usr/bin/env node
/**
 * Phase 9 P0 — בדיקות Storage ו-RLS (local stack בלבד).
 * דורש property-media-private + מדיניות published/ (מיגרציה 20261210410000).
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
const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

const MIN_JPEG = Uint8Array.from(
  atob(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==',
  ),
  (c) => c.charCodeAt(0),
);

async function ensurePrivateBucket() {
  const { data: buckets } = await admin.storage.listBuckets();
  if (buckets?.some((b) => b.id === 'property-media-private')) return true;
  const { error } = await admin.storage.createBucket('property-media-private', { public: false });
  return !error;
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
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

async function run() {
  check('private_bucket_exists', await ensurePrivateBucket(), 'create bucket failed');

  const owner = await brokerUser('media-owner');
  const other = await brokerUser('media-other');
  const viewShare = await brokerUser('media-view');
  const editShare = await brokerUser('media-edit');
  const adminShare = await brokerUser('media-admin');

  const { data: prop, error: propErr } = await admin
    .from('properties')
    .insert({
      title: `Media P0 ${suffix}`,
      owner_id: owner.id,
      broker_id: owner.id,
      visibility: 'private',
    })
    .select('id')
    .single();
  check('property_created', !propErr && Boolean(prop?.id), propErr?.message);
  if (!prop?.id) {
    console.log(JSON.stringify(results, null, 2));
    process.exit(1);
  }

  await admin.from('property_shares').insert([
    { property_id: prop.id, shared_with: viewShare.id, shared_by: owner.id, permission_level: 'view' },
    { property_id: prop.id, shared_with: editShare.id, shared_by: owner.id, permission_level: 'edit' },
    { property_id: prop.id, shared_with: adminShare.id, shared_by: owner.id, permission_level: 'admin' },
  ]);

  const privPath = `${prop.id}/probe-${suffix}.jpg`;
  const pubPath = `published/${prop.id}/cover-${suffix}.jpg`;
  const blob = new Blob([MIN_JPEG], { type: 'image/jpeg' });

  const upPriv = await owner.client.storage.from('property-media-private').upload(privPath, blob, { upsert: true });
  check('owner_upload_private', !upPriv.error, upPriv.error?.message);

  const upPub = await owner.client.storage.from('property-images').upload(pubPath, blob, { upsert: true });
  check('owner_upload_published_listing', !upPub.error, upPub.error?.message);

  check('anon_list_private_bucket', Boolean((await anon.storage.from('property-media-private').list(prop.id)).error));
  check('anon_download_private', Boolean((await anon.storage.from('property-media-private').download(privPath)).error));
  check('other_broker_download_private', Boolean((await other.client.storage.from('property-media-private').download(privPath)).error));

  check('view_share_download_private', !(await viewShare.client.storage.from('property-media-private').download(privPath)).error);
  check('edit_share_download_private', !(await editShare.client.storage.from('property-media-private').download(privPath)).error);

  const signed = await owner.client.storage.from('property-media-private').createSignedUrl(privPath, 2);
  check('signed_url_created', Boolean(signed.data?.signedUrl));

  const anonPub = await anon.storage.from('property-images').download(pubPath);
  check('anon_can_download_published', !anonPub.error, anonPub.error?.message);

  const directUrl = `${LOCAL_API_URL}/storage/v1/object/public/property-images/${pubPath}`;
  const directRes = await fetch(directUrl);
  check('direct_public_url_published', directRes.ok, String(directRes.status));

  await admin.from('property_shares').delete().eq('property_id', prop.id).eq('shared_with', viewShare.id);
  check(
    'revoked_view_share_blocked',
    Boolean((await viewShare.client.storage.from('property-media-private').download(privPath)).error),
  );

  await owner.client.storage.from('property-images').remove([pubPath]);
  const afterUnpub = await anon.storage.from('property-images').download(pubPath);
  check('after_unpublish_anon_cannot_fetch', Boolean(afterUnpub.error));

  const { data: unit } = await admin
    .from('property_units')
    .insert({
      property_id: prop.id,
      broker_id: owner.id,
      unit_number: `M-${suffix}`,
      unit_type: 'office',
    })
    .select('id')
    .single();
  check('unit_created_for_listing_context', Boolean(unit?.id));

  console.log(JSON.stringify(results, null, 2));
  const failed = Object.values(results).filter((v) => v !== 'PASS');
  process.exit(failed.length ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});