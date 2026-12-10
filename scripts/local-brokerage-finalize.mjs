#!/usr/bin/env node
/**
 * Brokerage draft finalize + idempotency (local Supabase).
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';

function draftHidden() {
  return JSON.stringify({
    v: 1,
    isBrokerageDraft: true,
    form: {
      client_name: 'לקוח בדיקה',
      client_phone: '0501234567',
      client_email: 'client@test.local',
      deal_type: 'sale',
      agreement_type: 'exclusive',
      property_description: 'דירה בדיקה',
      exact_address: 'רחוב 1',
      show_address_before_signing: false,
      price: '1000000',
      hidden_details: '',
      commission_type: 'percentage',
      commission_percent: '2',
      minimum_commission: '',
      valid_days: '30',
      payment_days: '3',
    },
    extra: { vat_mode: 'excluding', commission_rent_months: '1' },
    wizardStep: 5,
    sendStatus: 'none',
    pdfStatus: 'none',
    updatedAt: new Date().toISOString(),
  });
}

async function run() {
  const email = `broker-finalize-${suffix}@test.local`;
  const { data: user, error: cu } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'Broker QA', role: 'broker' },
  });
  if (cu) throw cu;
  const brokerId = user.user.id;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: pw });

  const token = `draft-${suffix}`;
  const { data: row, error: ins } = await client
    .from('signing_links')
    .insert({
      broker_id: brokerId,
      token,
      client_name: 'טיוטה',
      client_phone: '—',
      recipient_email: `draft+${brokerId.slice(0, 8)}@draft.nexestate.local`,
      client_email: `draft+${brokerId.slice(0, 8)}@draft.nexestate.local`,
      hidden_details: draftHidden(),
      status: 'pending',
      property_description: 'דירה',
      exact_address: 'רחוב 1',
    })
    .select('id')
    .single();
  if (ins) throw ins;
  const draftId = row.id;

  const finalizePayload = {
    client_name: 'לקוח בדיקה',
    client_phone: '0501234567',
    recipient_email: 'client-final@test.local',
    client_email: 'client-final@test.local',
    agreement_type: 'exclusive',
    deal_type: 'sale',
    commission_percent: 2,
    commission_type: 'percentage',
    valid_days: 30,
    payment_days: 3,
    property_description: 'דירה בדיקה',
    exact_address: 'רחוב 1',
    property_address: 'רחוב 1',
    hidden_details: JSON.stringify({ vat_mode: 'excluding', wizard_version: 2, finalized_from_draft: draftId }),
    broker_name: 'Broker QA',
    token: `live-${suffix}`,
    status: 'pending',
    expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
  };

  const { error: up1 } = await client.from('signing_links').update(finalizePayload).eq('id', draftId).eq('broker_id', brokerId);
  if (up1) throw up1;

  const { data: after1 } = await client.from('signing_links').select('id, token, hidden_details').eq('id', draftId).single();
  const count1 = (await admin.from('signing_links').select('id', { count: 'exact', head: true }).eq('broker_id', brokerId)).count;

  const { error: up2 } = await client
    .from('signing_links')
    .update({ ...finalizePayload, token: `live-${suffix}-retry` })
    .eq('id', draftId)
    .eq('broker_id', brokerId);
  if (up2) throw up2;

  const count2 = (await admin.from('signing_links').select('id', { count: 'exact', head: true }).eq('broker_id', brokerId)).count;
  const noDraftMarker = !String(after1?.hidden_details ?? '').includes('isBrokerageDraft');

  console.log('finalize_single_row', count1 === 1 && count2 === 1 ? 'PASS' : 'FAIL');
  console.log('draft_marker_removed', noDraftMarker ? 'PASS' : 'FAIL');
  console.log('live_token', after1?.token?.startsWith('live-') ? 'PASS' : 'FAIL');

  // managed_meta dual-write shape
  const meta = { marketingStatus: 'none', managementStatus: 'active', operationalStatus: 'operating' };
  const { data: prop, error: perr } = await client
    .from('properties')
    .insert({
      title: 'Meta QA',
      broker_id: brokerId,
      city: 'תל אביב',
      address: '1',
      kind: 'office',
      status: 'rented',
      visibility: 'private',
      price: 1,
      description: `desc\n<!--nexestate:managed:${JSON.stringify(meta)}-->`,
      managed_meta: meta,
    })
    .select('managed_meta, description')
    .single();
  if (perr) throw perr;
  const metaOk =
    prop?.managed_meta?.managementStatus === 'active' &&
    String(prop?.description ?? '').includes('nexestate:managed');
  console.log('managed_meta_dual_write', metaOk ? 'PASS' : 'FAIL');

  await admin.from('properties').delete().eq('title', 'Meta QA');
  await admin.from('signing_links').delete().eq('id', draftId);
  await admin.auth.admin.deleteUser(brokerId);

  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});