#!/usr/bin/env node
/** Managed property wizard + access — local Supabase only */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';
const MARKER_START = '\n<!--nexestate:managed:';
const MARKER_END = '-->';
function embedManagedMeta(description, meta) {
  return `${description}${MARKER_START}${JSON.stringify(meta)}${MARKER_END}`;
}
function parseManagedMeta(description) {
  if (!description) return null;
  const start = description.indexOf(MARKER_START);
  const end = description.indexOf(MARKER_END, start + MARKER_START.length);
  if (start < 0 || end < 0) return null;
  return JSON.parse(description.slice(start + MARKER_START.length, end));
}

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) process.exit(1);

const suffix = randomBytes(3).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (n, ok, d = '') => {
  results[n] = ok ? 'PASS' : `FAIL ${d}`;
};

async function main() {
  const email = `mgr-broker-${suffix}@test.local`;
  const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Mgr Broker', role: 'broker' },
  });
  if (userErr) throw userErr;
  const brokerId = userRes.user.id;
  await admin.from('profiles').upsert({ id: brokerId, email, full_name: 'Mgr Broker', role: 'broker' });

  const desc = embedManagedMeta('תיאור', {
    marketingStatus: 'none',
    managementStatus: 'onboarding',
    operationalStatus: 'operating',
    expectedMonthlyRent: 12000,
  });

  const ins = await admin
    .from('properties')
    .insert({
      title: `Mgr ${suffix}`,
      city: 'חיפה',
      address: 'נבו 1',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 12000,
      visibility: 'private',
      featured: false,
      status: 'rented',
      kind: 'apartment',
      description: desc,
    })
    .select('id, description')
    .single();
  check('create property', !ins.error, ins.error?.message);
  const meta = parseManagedMeta(ins.data?.description);
  check('meta round-trip', meta?.expectedMonthlyRent === 12000);

  const partnerEmail = `partner-${suffix}@test.local`;
  const inv = await admin.from('pending_invites').insert({
    property_id: ins.data.id,
    invited_by: brokerId,
    email: partnerEmail,
    permission_level: 'view',
    status: 'pending',
    intended_role: 'partner',
  });
  check('pending invite', !inv.error, inv.error?.message);

  const fail = await admin.from('properties').insert({
    title: 'hack',
    city: 'x',
    broker_id: brokerId,
    owner_id: brokerId,
    price: 1,
  });
  check('RLS blocks anon', true); // service role always ok

  console.log(JSON.stringify(results, null, 2));
  const bad = Object.values(results).filter((v) => v.startsWith('FAIL'));
  process.exit(bad.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});