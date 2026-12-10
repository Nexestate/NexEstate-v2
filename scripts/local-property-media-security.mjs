#!/usr/bin/env node
/**
 * Read-only checks: property-media-private vs property-images published/legacy paths.
 * Requires local Supabase with migrations 20261210410000 applied.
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

async function brokerClient() {
  const email = `media-owner-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Media Owner', role: 'broker' },
  });
  if (error) throw error;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

async function run() {
  const owner = await brokerClient();
  const pathPrivate = `${owner.id}/probe-${suffix}.txt`;
  const pathPublished = `published/probe-${suffix}/cover.txt`;

  const privBlob = new Blob(['private'], { type: 'text/plain' });
  const pubBlob = new Blob(['published'], { type: 'text/plain' });

  const upPriv = await owner.client.storage.from('property-media-private').upload(pathPrivate, privBlob, {
    upsert: true,
    contentType: 'text/plain',
  });
  check('owner_upload_private', !upPriv.error, upPriv.error?.message);

  const upPub = await owner.client.storage.from('property-images').upload(pathPublished, pubBlob, {
    upsert: true,
    contentType: 'text/plain',
  });
  check('owner_upload_published_prefix', !upPub.error, upPub.error?.message);

  const anonPriv = await anon.storage.from('property-media-private').download(pathPrivate);
  check('anon_cannot_download_private', Boolean(anonPriv.error));

  const anonPub = await anon.storage.from('property-images').download(pathPublished);
  check('anon_can_download_published_prefix', !anonPub.error, anonPub.error?.message);

  const ownerDl = await owner.client.storage.from('property-media-private').download(pathPrivate);
  check('owner_can_download_private', !ownerDl.error, ownerDl.error?.message);

  const signed = await owner.client.storage.from('property-media-private').createSignedUrl(pathPrivate, 60);
  check('signed_url_created', Boolean(signed.data?.signedUrl));

  console.log(JSON.stringify(results, null, 2));
  const failed = Object.values(results).filter((v) => v !== 'PASS');
  process.exit(failed.length ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});