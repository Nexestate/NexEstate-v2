#!/usr/bin/env node
/**
 * Integration security checks (local). Uses synthetic credentials only.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (n, ok, d = '') => {
  results[n] = ok ? 'PASS' : `FAIL ${d}`;
};

async function run() {
  const suffix = randomBytes(3).toString('hex');
  const email = `intsec-${suffix}@test.local`;
  const pw = 'LocalTest!2026Aa';
  const { data: u } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { role: 'broker' },
  });
  const uid = u.user.id;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });

  const { error: viewErr } = await client.from('business_integration_connections_public').select('id').limit(1);
  check('public_view_exists', !viewErr, viewErr?.message ?? '');

  const { data: own } = await client
    .from('business_integration_connections_public')
    .select('id')
    .eq('manager_id', uid);
  check('public_view_readable', Array.isArray(own));

  const { data: secretCol } = await client
    .from('business_integration_connections')
    .select('credentials_encrypted')
    .eq('manager_id', uid)
    .limit(1);
  check(
    'credentials_column_not_readable',
    !!secretCol?.error || secretCol === null,
    secretCol?.error?.message ?? 'should not select ciphertext',
  );

  const { data: strangerAuth, error: strangerErr } = await admin.auth.admin.createUser({
    email: `intsec-b-${suffix}@test.local`,
    password: pw,
    email_confirm: true,
  });
  if (strangerErr || !strangerAuth?.user) throw strangerErr ?? new Error('stranger user');
  const strangerId = strangerAuth.user.id;
  await admin.from('business_integration_connections').insert({
    manager_id: strangerId,
    provider_slug: 'morning',
    status: 'connected',
    credentials_encrypted: { v: 1, env: 'sandbox', iv: 'aa', ciphertext: 'bb' },
  });

  const { data: leak } = await client
    .from('business_integration_connections_public')
    .select('id')
    .eq('manager_id', strangerId);
  check('view_no_other_tenant', (leak ?? []).length === 0);

  await admin.from('business_integration_connections').delete().eq('manager_id', strangerId);
  await admin.auth.admin.deleteUser(strangerId);
  await admin.auth.admin.deleteUser(uid);
}

run()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });