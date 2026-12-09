#!/usr/bin/env node
/**
 * notify-share auth matrix (LOCAL). Requires hardened index.ts (PR #35 branch)
 * and `npx supabase functions serve` (often --no-verify-jwt; app-level JWT still enforced).
 */
import { createClient } from '@supabase/supabase-js';
import { createHmac, randomBytes } from 'node:crypto';

const API_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const JWT_SECRET =
  process.env.LOCAL_SUPABASE_JWT_SECRET ||
  'super-secret-jwt-token-with-at-least-32-characters-long';

const suffix = randomBytes(3).toString('hex');
const results = {};

function expiredUserJwt(sub) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: 'supabase-demo',
      sub,
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) - 3600,
      iat: Math.floor(Date.now() / 1000) - 7200,
    }),
  ).toString('base64url');
  const data = `${header}.${payload}`;
  const sig = createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

async function postNotify(headers, body) {
  return fetch(`${API_URL}/functions/v1/notify-share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON, ...headers },
    body: JSON.stringify(body),
  });
}

async function main() {
  const admin = createClient(API_URL, SERVICE, { auth: { persistSession: false } });
  const pw = 'LocalTest!2026Aa';
  const brokerEmail = `jwt-broker-${suffix}@test.local`;
  const buyerEmail = `jwt-buyer-${suffix}@test.local`;
  const recipEmail = `jwt-recip-${suffix}@test.local`;

  const { data: bSign } = await createClient(API_URL, ANON).auth.signUp({
    email: brokerEmail,
    password: pw,
    options: { data: { role: 'broker', full_name: 'JWT Broker' } },
  });
  const brokerId = bSign.user?.id;
  const brokerTok = bSign.session?.access_token;

  await createClient(API_URL, ANON).auth.signUp({
    email: buyerEmail,
    password: pw,
    options: { data: { role: 'buyer', full_name: 'JWT Buyer' } },
  });
  const buyerSi = await createClient(API_URL, ANON).auth.signInWithPassword({ email: buyerEmail, password: pw });
  const buyerTok = buyerSi.data.session?.access_token;

  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: 'JWT matrix',
      address: 'x',
      city: 'y',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
    })
    .select('id')
    .single();

  await admin.auth.admin.createUser({ email: recipEmail, password: pw, email_confirm: true });
  const { data: recipProf } = await admin.from('profiles').select('id').ilike('email', recipEmail).single();
  await admin.from('property_shares').insert({
    property_id: prop.id,
    shared_with: recipProf.id,
    shared_by: brokerId,
    permission_level: 'view',
  });

  const baseBody = {
    recipientEmail: recipEmail,
    entityId: prop.id,
    entityName: 'JWT matrix',
    permissionLevel: 'view',
    entityType: 'property',
  };

  const noJwt = await postNotify({}, baseBody);
  results.no_authorization_header = noJwt.status === 401 ? 'PASS' : `FAIL:${noJwt.status}`;

  const fakeJwt = await postNotify({ Authorization: 'Bearer not.a.jwt' }, baseBody);
  results.fake_jwt = fakeJwt.status === 401 ? 'PASS' : `FAIL:${fakeJwt.status}`;

  const expired = await postNotify(
    { Authorization: `Bearer ${expiredUserJwt(brokerId)}` },
    baseBody,
  );
  results.expired_jwt = expired.status === 401 ? 'PASS' : `FAIL:${expired.status}`;

  const anonJwt = ANON;
  const anonAsUser = await postNotify({ Authorization: `Bearer ${anonJwt}` }, baseBody);
  results.anon_key_as_bearer = anonAsUser.status === 401 ? 'PASS' : `FAIL:${anonAsUser.status}`;

  const unauthorized = await postNotify({ Authorization: `Bearer ${buyerTok}` }, baseBody);
  results.buyer_without_manage_right =
    unauthorized.status === 403 ? 'PASS' : `FAIL:${unauthorized.status}`;

  const legit = await postNotify({ Authorization: `Bearer ${brokerTok}` }, baseBody);
  const legitJson = await legit.json().catch(() => ({}));
  results.broker_authorized =
    legit.ok && (legitJson.success || legitJson.duplicate || legitJson.warning) ? 'PASS' : `FAIL:${legit.status}`;

  console.log(
    JSON.stringify(
      {
        target: API_URL,
        gateway_note:
          'supabase/config.toml [functions.notify-share] verify_jwt=true for deployed Kong; local `functions serve --no-verify-jwt` skips gateway — in-function auth.getUser() is authoritative on PR #35 code.',
        results,
      },
      null,
      2,
    ),
  );
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});