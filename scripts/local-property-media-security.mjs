#!/usr/bin/env node
/**
 * Phase 9 P0 — בדיקות Storage ו-RLS (local stack בלבד).
 * דורש: node scripts/local-db-full-bootstrap.mjs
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

async function ensureProfile(userId, email, fullName, role = 'broker') {
  const { error } = await admin.from('profiles').upsert({
    id: userId,
    email,
    full_name: fullName,
    role,
  });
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
  await ensureProfile(data.user.id, email, label);
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

async function revokePublishedListingMedia(propertyId) {
  const folder = `published/${propertyId}`;
  const { data: listed } = await admin.storage.from('property-images').list(folder, { limit: 200 });
  const paths = (listed ?? []).map((o) => `${folder}/${o.name}`);
  if (paths.length) await admin.storage.from('property-images').remove(paths);
  const { data: row } = await admin.from('properties').select('images').eq('id', propertyId).single();
  const current = (row?.images ?? []).flat?.() ? row.images : [];
  const arr = Array.isArray(current) ? current : [];
  const next = arr.filter(
    (ref) =>
      typeof ref === 'string' &&
      !ref.includes(`/published/${propertyId}/`) &&
      !(ref.startsWith('published/') && ref.includes(propertyId)),
  );
  if (next.length !== arr.length) {
    await admin.from('properties').update({ images: next }).eq('id', propertyId);
  }
}

async function run() {
  const owner = await brokerUser('media-owner');
  const other = await brokerUser('media-other');
  const viewShare = await brokerUser('media-view');
  const editShare = await brokerUser('media-edit');

  const { data: propA } = await admin
    .from('properties')
    .insert({ title: `Media A ${suffix}`, owner_id: owner.id, broker_id: owner.id, visibility: 'private' })
    .select('id')
    .single();
  const { data: propB } = await admin
    .from('properties')
    .insert({ title: `Media B ${suffix}`, owner_id: owner.id, broker_id: owner.id, visibility: 'private' })
    .select('id')
    .single();
  check('properties_created', Boolean(propA?.id && propB?.id));
  if (!propA?.id) {
    console.log(JSON.stringify(results, null, 2));
    process.exit(1);
  }

  await admin.from('property_shares').insert([
    { property_id: propA.id, shared_with: viewShare.id, shared_by: owner.id, permission_level: 'view' },
    { property_id: propA.id, shared_with: editShare.id, shared_by: owner.id, permission_level: 'edit' },
  ]);

  const privPath = `${propA.id}/probe-${suffix}.jpg`;
  const pubPathA = `published/${propA.id}/cover-${suffix}.jpg`;
  const pubPathB = `published/${propB.id}/cover-${suffix}.jpg`;
  const blob = new Blob([MIN_JPEG], { type: 'image/jpeg' });

  check('owner_upload_private', !(await owner.client.storage.from('property-media-private').upload(privPath, blob)).error);
  check('owner_upload_published_a', !(await owner.client.storage.from('property-images').upload(pubPathA, blob)).error);
  check('owner_upload_published_b', !(await owner.client.storage.from('property-images').upload(pubPathB, blob)).error);

  check('anon_download_private', Boolean((await anon.storage.from('property-media-private').download(privPath)).error));
  check('other_broker_private_blocked', Boolean((await other.client.storage.from('property-media-private').download(privPath)).error));
  check('view_share_private_ok', !(await viewShare.client.storage.from('property-media-private').download(privPath)).error);
  check('edit_share_private_ok', !(await editShare.client.storage.from('property-media-private').download(privPath)).error);

  const signed = await owner.client.storage.from('property-media-private').createSignedUrl(privPath, 2);
  const signedUrl = signed.data?.signedUrl;
  check('signed_url_created', Boolean(signedUrl));
  const liveFetch = signedUrl ? await fetch(signedUrl) : { ok: false };
  check('signed_url_live', liveFetch.ok);
  await new Promise((r) => setTimeout(r, 2500));
  const expiredFetch = signedUrl ? await fetch(signedUrl) : { ok: false };
  check('signed_url_expired', !expiredFetch.ok, String(expiredFetch.status));

  check('anon_published_ok', !(await anon.storage.from('property-images').download(pubPathA)).error);
  const directUrl = `${LOCAL_API_URL}/storage/v1/object/public/property-images/${pubPathA}`;
  check('direct_public_url', (await fetch(directUrl)).ok);

  await admin.from('property_shares').delete().eq('property_id', propA.id).eq('shared_with', viewShare.id);
  check('revoked_share_blocked', Boolean((await viewShare.client.storage.from('property-media-private').download(privPath)).error));

  await admin
    .from('properties')
    .update({
      images: [
        `nexestate-private:${propA.id}/${privPath.split('/').pop()}`,
        `${LOCAL_API_URL}/storage/v1/object/public/property-images/${pubPathA}`,
      ],
    })
    .eq('id', propA.id);

  await revokePublishedListingMedia(propA.id);
  check('unpublish_removes_public_a', Boolean((await anon.storage.from('property-images').download(pubPathA)).error));
  check('unpublish_keeps_public_b', !(await anon.storage.from('property-images').download(pubPathB)).error);
  check('private_ref_survives_unpublish', !(await owner.client.storage.from('property-media-private').download(privPath)).error);

  const { data: after } = await admin.from('properties').select('images').eq('id', propA.id).single();
  const imgs = after?.images ?? [];
  check(
    'db_strips_published_refs',
    Array.isArray(imgs) && imgs.some((r) => String(r).includes('nexestate-private')) && !imgs.some((r) => String(r).includes('published/')),
  );

  console.log(JSON.stringify(results, null, 2));
  process.exit(Object.values(results).some((v) => v !== 'PASS') ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});