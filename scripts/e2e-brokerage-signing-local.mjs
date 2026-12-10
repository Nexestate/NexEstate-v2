#!/usr/bin/env node
/**
 * Brokerage draft → finalize → synthetic sign (local Supabase + service role for sign RPC if needed).
 * Synthetic data only.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, LOCAL_ANON_KEY } from './integration-env.mjs';

const suffix = randomBytes(4).toString('hex');
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const STEPS = [];
const step = (name, ok, detail = '') => {
  STEPS.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function run() {
  const email = `brk-e2e-${suffix}@test.local`;
  const pw = 'LocalTest!2026Aa';
  const { data: auth } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'E2E Broker', role: 'broker' },
  });
  const brokerId = auth.user.id;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });

  const draftHidden = JSON.stringify({
    v: 1,
    isBrokerageDraft: true,
    form: {
      client_name: 'לקוח סינתטי',
      client_phone: '0500000000',
      client_email: `client-${suffix}@test.local`,
      deal_type: 'sale',
      agreement_type: 'exclusive',
      property_description: 'דירת בדיקה',
      exact_address: 'רחוב הסינתטי 1',
      show_address_before_signing: true,
      price: '1500000',
      commission_type: 'percentage',
      commission_percent: '2',
      minimum_commission: '',
      valid_days: '30',
      payment_days: '3',
    },
    extra: { vat_mode: 'excluding', commission_rent_months: '1' },
    wizardStep: 5,
  });

  const { data: draft, error: dErr } = await client
    .from('signing_links')
    .insert({
      broker_id: brokerId,
      token: `draft-e2e-${suffix}`,
      client_name: 'טיוטה',
      client_phone: '—',
      deal_type: 'sale',
      agreement_type: 'exclusive',
      property_description: 'דירת בדיקה',
      exact_address: 'רחוב הסינתטי 1',
      hidden_details: draftHidden,
      status: 'pending',
    })
    .select('id')
    .single();
  step('create_draft', !dErr, dErr?.message);

  const liveToken = `live-e2e-${suffix}`;
  const { error: finErr } = await client
    .from('signing_links')
    .update({
      client_name: 'לקוח סינתטי',
      client_phone: '0500000000',
      client_email: `client-${suffix}@test.local`,
      hidden_details: JSON.stringify({
        vat_mode: 'excluding',
        wizard_version: 2,
        finalized_from_draft: draft?.id,
      }),
      token: liveToken,
      status: 'pending',
      commission_percent: 2,
    })
    .eq('id', draft?.id);
  step('finalize_single_row', !finErr, finErr?.message);

  const { count } = await admin
    .from('signing_links')
    .select('id', { count: 'exact', head: true })
    .eq('broker_id', brokerId);
  step('no_duplicate_rows', count === 1);

  const { error: signErr } = await admin
    .from('signing_links')
    .update({
      status: 'signed',
      signed_at: new Date().toISOString(),
      signature_data: { image: 'data:image/png;base64,iVBORw0KGgo=' },
    })
    .eq('token', liveToken);
  step('synthetic_signed', !signErr, signErr?.message);

  await admin.from('signing_links').delete().eq('id', draft?.id);
  await admin.auth.admin.deleteUser(brokerId);

  const failed = STEPS.filter((s) => !s.ok);
  process.exit(failed.length ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});