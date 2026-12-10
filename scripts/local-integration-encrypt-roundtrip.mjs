#!/usr/bin/env node
/**
 * Local-only: encrypt save with synthetic credentials (requires local Edge + key in supabase/.env.local).
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) process.exit(1);

const suffix = randomBytes(3).toString('hex');
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = `enc-${suffix}@test.local`;
const pw = 'LocalTest!2026Aa';

let failed = 0;
const pass = (label) => console.log(`PASS  ${label}`);
const fail = (label, detail = '') => {
  console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  failed += 1;
};

const { data: u } = await admin.auth.admin.createUser({
  email,
  password: pw,
  email_confirm: true,
});
const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY);
await client.auth.signInWithPassword({ email, password: pw });

const { data: fn, error: testErr } = await client.functions.invoke('save-integration-connection', {
  body: {
    provider_slug: 'morning',
    test_only: true,
    credentials: { client_id: 'synthetic-test', client_secret: 'synthetic-test' },
    environment: 'sandbox',
  },
});

if (testErr || !fn?.ok) fail('test_only_synthetic', testErr?.message ?? fn?.detail);
else pass('test_only_synthetic');

const saveAttempt = await client.functions.invoke('save-integration-connection', {
  body: {
    provider_slug: 'morning',
    credentials: { client_id: 'synthetic-save', client_secret: 'synthetic-save' },
    environment: 'sandbox',
  },
});

if (saveAttempt.error) {
  fail('save_encrypted', saveAttempt.error.message);
} else if (saveAttempt.data?.code === 'ENCRYPTION_NOT_CONFIGURED') {
  fail('save_encrypted', 'encryption key missing on local Edge — run sync-local-integration-key-from-recovery.mjs and restart supabase');
} else if (!saveAttempt.data?.success) {
  fail('save_encrypted', saveAttempt.data?.error ?? 'unknown');
} else {
  pass('save_encrypted');
}

const { data: row } = await admin
  .from('business_integration_connections')
  .select('credentials_encrypted')
  .eq('manager_id', u.user.id)
  .maybeSingle();

if (row?.credentials_encrypted?.ciphertext && row?.credentials_encrypted?.iv) {
  pass('stored_envelope_v1');
} else {
  fail('stored_envelope_v1', row ? 'missing iv/ciphertext' : 'no row');
}

const { data: directRead, error: directErr } = await client
  .from('business_integration_connections')
  .select('credentials_encrypted')
  .eq('manager_id', u.user.id);

if (directErr) pass('rest_ciphertext_denied');
else fail('rest_ciphertext_denied', 'authenticated could read ciphertext column');

const { data: disconnectData, error: discErr } = await client.functions.invoke('save-integration-connection', {
  body: { provider_slug: 'morning', disconnect: true },
});
if (discErr || !disconnectData?.disconnected) fail('disconnect', discErr?.message);
else pass('disconnect');

await admin.from('business_integration_connections').delete().eq('manager_id', u.user.id);
await admin.auth.admin.deleteUser(u.user.id);

console.log(`\n${failed === 0 ? 'ALL PASS' : `${failed} FAIL`}`);
process.exit(failed ? 1 : 0);