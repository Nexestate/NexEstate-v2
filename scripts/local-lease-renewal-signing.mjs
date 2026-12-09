#!/usr/bin/env node
/** Local-only: renewal authorization, full terms copy, signing → activation (DRAFT_20261209200000). */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing to run against non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};
const iso = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const addDays = (n) => iso(new Date(today.getTime() + n * 86_400_000));

async function user(label) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name: label, role: 'broker' } });
  if (error) throw error;
  const client = anon();
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client };
}

async function run() {
  const a = await user('renew-a');
  const b = await user('renew-b');
  const { data: prop } = await admin
    .from('properties')
    .insert({ title: `Renew ${suffix}`, address: 'Renew St 1', city: 'TLV', broker_id: a.id, owner_id: a.id, price: 1, visibility: 'private', featured: false })
    .select('id')
    .single();
  const { data: tenant } = await admin.from('tenants').insert({ manager_id: a.id, full_name: `Renew Tenant ${suffix}`, email: `rt-${suffix}@test.local` }).select('id').single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, broker_id: a.id, unit_number: `R${suffix}`, unit_status: 'occupied', monthly_rent: 5000 })
    .select('id')
    .single();
  const terms = {
    payment_day: 10,
    payment_method: 'checks',
    deposit: 10000,
    index_linked: true,
    rent_increase_type: 'percent',
    rent_increase_value: 3,
    special_terms: `חניה ${suffix}`,
    notice_period_days: 60,
    security_deposit_type: 'bank_guarantee',
    security_deposit_amount: 15000,
  };
  const prevSigned = '2025-12-01T10:00:00+00:00';
  const { data: prev, error: pErr } = await admin
    .from('leases')
    .insert({
      property_id: prop.id, unit_id: unit.id, tenant_id: tenant.id, manager_id: a.id,
      start_date: addDays(-365), end_date: addDays(-1), monthly_rent: 5000, is_active: true,
      agreement_signed_at: prevSigned, agreement_document_url: 'prev.pdf', documents: ['prev.pdf'], ...terms,
    })
    .select('*')
    .single();
  if (pErr) throw pErr;

  const args = (extra = {}) => ({
    p_previous_lease_id: prev.id, p_start_date: addDays(0), p_end_date: addDays(364), p_monthly_rent: 5200,
    p_close_previous: true, p_include_vat: false, p_vat_rate: null, p_require_signature: true, ...extra,
  });

  const foreign = await b.client.rpc('renew_lease_atomic', args());
  check('other_broker_cannot_renew', foreign.error?.message?.includes('lease_not_permitted'), foreign.error?.message);
  const anonRenew = await anon().rpc('renew_lease_atomic', args());
  check('anon_cannot_renew', !!anonRenew.error);

  const renewed = await a.client.rpc('renew_lease_atomic', args());
  check('owner_renew_with_signature', !renewed.error && !!renewed.data, renewed.error?.message);
  const newId = renewed.data;
  const { data: nl } = await admin.from('leases').select('*').eq('id', newId).single();
  check('new_lease_inactive_until_signed', nl.is_active === false && nl.requires_signature === true);
  const copied = Object.entries(terms).every(([k, v]) => String(nl[k]) === String(v));
  check('terms_copied', copied, JSON.stringify(Object.fromEntries(Object.keys(terms).map((k) => [k, nl[k]]))));
  check('signature_not_copied', nl.agreement_signed_at === null && nl.agreement_document_url === null && (nl.documents ?? []).length === 0);
  const { data: prevAfterRenew } = await admin.from('leases').select('is_active').eq('id', prev.id).single();
  check('prev_still_active_until_signed', prevAfterRenew.is_active === true);

  const dup = await a.client.rpc('renew_lease_atomic', args());
  check('duplicate_renewal_blocked', dup.error?.message?.includes('lease_already_renewed'), dup.error?.message);

  const sched = await admin.rpc('activate_due_scheduled_leases');
  const { data: stillInactive } = await admin.from('leases').select('is_active').eq('id', newId).single();
  check('scheduler_skips_unsigned', !sched.error && stillInactive.is_active === false, sched.error?.message);

  const bLink = await b.client.rpc('create_lease_renewal_signing_link', { p_lease_id: newId });
  check('other_broker_cannot_create_link', bLink.error?.message?.includes('lease_not_permitted'), bLink.error?.message);
  const link = await a.client.rpc('create_lease_renewal_signing_link', { p_lease_id: newId });
  check('owner_creates_signing_link', !link.error && link.data?.[0]?.token, link.error?.message);
  if (link.error) { console.table(results); throw link.error; }
  const { link_id: linkId, token } = link.data[0];
  const again = await a.client.rpc('create_lease_renewal_signing_link', { p_lease_id: newId });
  check('signing_link_deduped', again.data?.[0]?.link_id === linkId);

  const pub = await anon().rpc('get_signing_link_public_by_token', { p_token: token });
  const pubRow = Array.isArray(pub.data) ? pub.data[0] : pub.data;
  check('public_signing_link_lease_renewal', !pub.error && pubRow?.agreement_type === 'lease_renewal', pub.error?.message);
  const termsRes = await anon().rpc('get_lease_renewal_terms_by_token', { p_token: token });
  check('public_renewal_terms', typeof termsRes.data === 'string' && termsRes.data.includes('הסכם חידוש שכירות') && termsRes.data.includes('5,200.00'), termsRes.error?.message ?? termsRes.data);
  const badTerms = await anon().rpc('get_lease_renewal_terms_by_token', { p_token: 'nope' });
  check('public_renewal_terms_wrong_token_null', badTerms.data === null);

  const signed = await anon().rpc('complete_signing_by_token', {
    p_token: token, p_client_name: `Renew Tenant ${suffix}`, p_client_phone: '0500000000',
    p_client_email: `rt-${suffix}@test.local`, p_signature_data: { strokes: [[0, 0, 1, 1]] },
  });
  check('tenant_signs_via_public_rpc', signed.data === true, signed.error?.message);

  const { data: nlSigned } = await admin.from('leases').select('*').eq('id', newId).single();
  const { data: prevFinal } = await admin.from('leases').select('*').eq('id', prev.id).single();
  check('new_lease_signed_and_active', nlSigned.agreement_signed_at !== null && nlSigned.is_active === true);
  check('prev_closed_on_activation', prevFinal.is_active === false);
  check(
    'prev_agreement_untouched',
    new Date(prevFinal.agreement_signed_at).toISOString() === new Date(prevSigned).toISOString() &&
      prevFinal.agreement_document_url === 'prev.pdf' && JSON.stringify(prevFinal.documents) === '["prev.pdf"]',
  );

  await admin.from('signing_links').update({ pdf_url: `signed-contracts/${linkId}.pdf` }).eq('id', linkId);
  const { data: nlPdf } = await admin.from('leases').select('agreement_document_url, documents').eq('id', newId).single();
  check('signed_pdf_stored_on_new_lease', nlPdf.agreement_document_url === `signed-contracts/${linkId}.pdf` && nlPdf.documents?.includes(`signed-contracts/${linkId}.pdf`));
  const { data: prevPdf } = await admin.from('leases').select('agreement_document_url').eq('id', prev.id).single();
  check('prev_pdf_not_overwritten', prevPdf.agreement_document_url === 'prev.pdf');

  const resign = await anon().rpc('complete_signing_by_token', {
    p_token: token, p_client_name: 'x', p_client_phone: 'x', p_client_email: 'x@x', p_signature_data: {},
  });
  check('cannot_sign_twice', resign.data === false);

  // Future renewal without signature requirement keeps old behaviour (scheduled activation).
  const { data: prev2 } = await admin
    .from('leases')
    .insert({ property_id: prop.id, tenant_id: tenant.id, manager_id: a.id, start_date: addDays(-30), end_date: addDays(30), monthly_rent: 3000, is_active: true })
    .select('id')
    .single();
  const fut = await a.client.rpc('renew_lease_atomic', { ...args(), p_previous_lease_id: prev2.id, p_start_date: addDays(31), p_end_date: addDays(400), p_require_signature: false });
  const { data: futRow } = await admin.from('leases').select('is_active, requires_signature').eq('id', fut.data).single();
  check('future_unsigned_flow_unchanged', !fut.error && futRow.is_active === false && futRow.requires_signature === false, fut.error?.message);

  await admin.from('signing_links').delete().eq('id', linkId);
  await admin.from('leases').delete().eq('property_id', prop.id);
  await admin.from('property_units').delete().eq('id', unit.id);
  await admin.from('tenants').delete().eq('id', tenant.id);
  await admin.from('properties').delete().eq('id', prop.id);
  for (const u of [a, b]) await admin.auth.admin.deleteUser(u.id);

  console.table(results);
  const failed = Object.values(results).filter((v) => v !== 'PASS').length;
  console.log(`${Object.keys(results).length - failed}/${Object.keys(results).length} PASS`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});

