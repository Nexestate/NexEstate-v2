#!/usr/bin/env node
/**
 * Local-only: Finance Phase B ledger (charges, receipts, allocations, balances, RLS).
 * Requires local stack (127.0.0.1:54421) with 20261209160000 + 20261209210000 finance drafts applied.
 */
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
const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};
const errIs = (res, code) => !!res.error && String(res.error.message).includes(code);

async function userClient(label) {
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

const receiptArgs = (key, tenantId, leaseId, amount, allocations = [], extra = {}) => ({
  p_idempotency_key: key,
  p_tenant_id: tenantId,
  p_lease_id: leaseId,
  p_method: 'bank_transfer',
  p_amount: amount,
  p_received_at: new Date().toISOString(),
  p_reference: `QA-${suffix}`,
  p_notes: null,
  p_receipt_type: 'payment',
  p_allocations: allocations,
  ...extra,
});

async function run() {
  const a = await userClient('fin-broker-a');
  const b = await userClient('fin-broker-b');

  const { data: prop, error: pErr } = await admin
    .from('properties')
    .insert({ title: `QA Finance ${suffix}`, owner_id: a.id, broker_id: a.id })
    .select('id')
    .single();
  if (pErr) throw pErr;
  const { data: tenants, error: tErr } = await admin
    .from('tenants')
    .insert([
      { manager_id: a.id, full_name: `QA Fin Tenant ${suffix}` },
      { manager_id: b.id, full_name: `QA Fin Other ${suffix}` },
    ])
    .select('id');
  if (tErr) throw tErr;
  const [tenant, otherTenant] = tenants.map((t) => t.id);

  const year = new Date().getFullYear();
  const { data: lease, error: lErr } = await admin
    .from('leases')
    .insert({
      property_id: prop.id,
      manager_id: a.id,
      tenant_id: tenant,
      start_date: `${year - 1}-01-01`,
      end_date: `${year + 1}-12-31`,
      monthly_rent: 5000,
      payment_day: 10,
    })
    .select('id, monthly_rent')
    .single();
  if (lErr) throw lErr;

  // Rent generation
  const from = `${year}-01-01`;
  const to = `${year}-03-31`;
  const gen = await a.client.rpc('finance_generate_rent_charges', { p_lease_id: lease.id, p_from: from, p_to: to });
  check('generate_rent_3_months', gen.data === 3, gen.error?.message ?? String(gen.data));
  const gen2 = await a.client.rpc('finance_generate_rent_charges', { p_lease_id: lease.id, p_from: from, p_to: to });
  check('generate_rent_idempotent', gen2.data === 0, gen2.error?.message ?? String(gen2.data));
  const genOther = await b.client.rpc('finance_generate_rent_charges', { p_lease_id: lease.id, p_from: from, p_to: to });
  check('generate_rent_other_manager_denied', errIs(genOther, 'finance_lease_not_owned'));

  const { data: vatLease } = await admin
    .from('leases')
    .insert({
      property_id: prop.id,
      manager_id: a.id,
      tenant_id: tenant,
      start_date: `${year + 1}-01-01`,
      end_date: `${year + 1}-12-31`,
      monthly_rent: 1000,
      include_vat: true,
      vat_rate: 18,
    })
    .select('id')
    .single();
  const vatFrom = `${year + 1}-01-01`;
  const vatGuess = await a.client.rpc('finance_generate_rent_charges', { p_lease_id: vatLease.id, p_from: vatFrom, p_to: vatFrom });
  check('vat_lease_requires_explicit_basis', errIs(vatGuess, 'finance_rent_vat_basis_required'), vatGuess.error?.message);
  await admin.from('leases').update({ monthly_rent_amount_basis: 'net' }).eq('id', vatLease.id);
  const vatNet = await a.client.rpc('finance_generate_rent_charges', { p_lease_id: vatLease.id, p_from: vatFrom, p_to: vatFrom });
  const { data: vatCharge } = await admin.from('billing_charges').select('amount, amount_basis').eq('lease_id', vatLease.id).single();
  check('vat_lease_net_rent_payable_gross', vatNet.data === 1 && Number(vatCharge?.amount) === 1180 && vatCharge?.amount_basis === 'net', JSON.stringify(vatCharge));
  await admin.from('billing_charges').delete().eq('lease_id', vatLease.id);
  await admin.from('leases').update({ monthly_rent_amount_basis: 'gross', monthly_rent: 1180 }).eq('id', vatLease.id);
  const vatGross = await a.client.rpc('finance_generate_rent_charges', { p_lease_id: vatLease.id, p_from: vatFrom, p_to: vatFrom });
  const { data: grossCharge } = await admin.from('billing_charges').select('amount, amount_basis').eq('lease_id', vatLease.id).single();
  check(
    'vat_lease_gross_no_double_vat',
    vatGross.data === 1 && Number(grossCharge?.amount) === 1180 && grossCharge?.amount_basis === 'gross',
    JSON.stringify(grossCharge),
  );
  await admin.from('billing_charges').delete().eq('lease_id', vatLease.id);
  await admin.from('leases').delete().eq('id', vatLease.id);

  const { data: rentCharges } = await a.client
    .from('finance_charge_balances')
    .select('id, amount, due_date, remaining_amount, status')
    .eq('lease_id', lease.id)
    .order('due_date');
  check('rent_due_day_from_lease', rentCharges?.[0]?.due_date === `${year}-01-10`, rentCharges?.[0]?.due_date);

  // Ancillary charge at property + unit level
  const anc = await a.client
    .from('billing_charges')
    .insert({
      manager_id: a.id,
      property_id: prop.id,
      tenant_id: tenant,
      lease_id: lease.id,
      category: 'management_fee',
      description: 'דמי ניהול',
      amount: 300,
      frequency: 'monthly',
      due_date: `${year}-01-10`,
      vat_applicable: true,
      vat_rate: 18,
      amount_basis: 'gross',
      payee_type: 'management',
    })
    .select('id')
    .single();
  check('ancillary_charge_insert', !anc.error, anc.error?.message);

  const crossTenant = await a.client.from('billing_charges').insert({
    manager_id: a.id,
    tenant_id: otherTenant,
    category: 'custom',
    description: 'x',
    amount: 1,
    frequency: 'one_time',
    due_date: from,
  });
  check('charge_on_foreign_tenant_denied', errIs(crossTenant, 'finance_tenant_not_owned'), crossTenant.error?.message);
  const spoofManager = await a.client.from('billing_charges').insert({
    manager_id: b.id,
    category: 'custom',
    description: 'x',
    amount: 1,
    frequency: 'one_time',
    due_date: from,
  });
  check('charge_spoof_manager_denied', !!spoofManager.error);

  // Partial payment + allocation
  const [jan, feb, mar] = rentCharges.map((c) => c.id);
  const r1 = await a.client.rpc(
    'finance_record_receipt',
    receiptArgs(`fin-${suffix}-1`, tenant, lease.id, 7000, [
      { charge_id: jan, amount: 5000 },
      { charge_id: feb, amount: 2000 },
    ]),
  );
  check('record_receipt_with_allocations', !r1.error && !!r1.data, r1.error?.message);
  const r1again = await a.client.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-1`, tenant, lease.id, 7000, []));
  check('record_receipt_idempotent', r1again.data === r1.data);

  const { data: afterR1 } = await a.client.from('finance_charge_balances').select('id, status, remaining_amount').in('id', [jan, feb]);
  const st = Object.fromEntries((afterR1 ?? []).map((c) => [c.id, c]));
  check('charge_paid_status', st[jan]?.status === 'paid' && Number(st[jan]?.remaining_amount) === 0);
  check('charge_partial_status', st[feb]?.status === 'partially_paid' && Number(st[feb]?.remaining_amount) === 3000);

  const over = await a.client.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-2`, tenant, lease.id, 9000, [{ charge_id: feb, amount: 3500 }]));
  check('over_allocation_rejected', errIs(over, 'finance_over_allocation'), over.error?.message);
  const exceeds = await a.client.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-3`, tenant, lease.id, 100, [{ charge_id: mar, amount: 200 }]));
  check('allocation_exceeds_receipt_rejected', errIs(exceeds, 'finance_allocation_exceeds_receipt'), exceeds.error?.message);
  const { count: orphanCount } = await admin
    .from('payment_receipts')
    .select('id', { count: 'exact', head: true })
    .in('idempotency_key', [`fin-${suffix}-2`, `fin-${suffix}-3`]);
  check('rejected_receipts_rolled_back', orphanCount === 0, String(orphanCount));

  const foreignAlloc = await b.client.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-4`, null, null, 100, [{ charge_id: mar, amount: 100 }]));
  check('allocate_to_foreign_charge_denied', errIs(foreignAlloc, 'finance_charge_not_owned'), foreignAlloc.error?.message);

  const directAlloc = await a.client.from('payment_allocations').insert({ receipt_id: r1.data, charge_id: mar, amount: 1 });
  check('direct_allocation_insert_denied', !!directAlloc.error);
  const directReceipt = await a.client
    .from('payment_receipts')
    .insert({ manager_id: a.id, method: 'cash', amount: 1 });
  check('direct_receipt_insert_denied', !!directReceipt.error);
  const editReceipt = await a.client.from('payment_receipts').update({ amount: 1 }).eq('id', r1.data).select('id');
  check('direct_receipt_update_denied', !!editReceipt.error || (editReceipt.data ?? []).length === 0);

  // Credit (overpayment) then allocate later
  const credit = await a.client.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-5`, tenant, lease.id, 1000, []));
  check('unallocated_receipt_is_credit', !credit.error, credit.error?.message);
  const deposit = await a.client.rpc(
    'finance_record_receipt',
    receiptArgs(`fin-${suffix}-6`, tenant, lease.id, 10000, [], { p_method: 'check', p_receipt_type: 'security_deposit' }),
  );
  check('security_deposit_recorded', !deposit.error, deposit.error?.message);
  const depositAlloc = await a.client.rpc(
    'finance_record_receipt',
    receiptArgs(`fin-${suffix}-7`, tenant, lease.id, 100, [{ charge_id: mar, amount: 100 }], { p_receipt_type: 'security_deposit' }),
  );
  check('deposit_cannot_allocate', errIs(depositAlloc, 'finance_only_payments_allocate'));

  const { data: bal1 } = await a.client.from('finance_tenant_balances').select('*').eq('tenant_id', tenant).single();
  check('balance_credit', Number(bal1?.credit_amount) === 1000, JSON.stringify(bal1));
  check('balance_deposit_held', Number(bal1?.deposits_held) === 10000);

  const alloc = await a.client.rpc('finance_allocate_receipt', { p_receipt_id: credit.data, p_allocations: [{ charge_id: feb, amount: 1000 }] });
  check('allocate_credit_later', !alloc.error, alloc.error?.message);
  const { data: bal2 } = await a.client.from('finance_tenant_balances').select('*').eq('tenant_id', tenant).single();
  check('credit_consumed', Number(bal2?.credit_amount) === 0);

  // Void reopens charges
  const voidNoReason = await a.client.rpc('finance_void_receipt', { p_receipt_id: r1.data, p_reason: ' ' });
  check('void_requires_reason', errIs(voidNoReason, 'finance_void_reason_required'));
  const voidOther = await b.client.rpc('finance_void_receipt', { p_receipt_id: r1.data, p_reason: 'x' });
  check('void_other_manager_denied', errIs(voidOther, 'finance_receipt_not_owned'));
  const v = await a.client.rpc('finance_void_receipt', { p_receipt_id: r1.data, p_reason: 'הוזן בטעות' });
  check('void_receipt', !v.error, v.error?.message);
  const { data: afterVoid } = await a.client.from('finance_charge_balances').select('id, status, remaining_amount').in('id', [jan, feb]);
  const sv = Object.fromEntries((afterVoid ?? []).map((c) => [c.id, c]));
  check('void_reopens_charge', sv[jan]?.status === 'open' && Number(sv[jan]?.remaining_amount) === 5000);
  check('void_keeps_other_allocations', sv[feb]?.status === 'partially_paid' && Number(sv[feb]?.remaining_amount) === 4000);

  const voidCharge = await a.client.from('billing_charges').update({ status: 'void' }).eq('id', feb);
  check('void_charge_with_allocations_denied', errIs(voidCharge, 'finance_charge_has_allocations'), voidCharge.error?.message);

  // Isolation
  const bSees = await b.client.from('billing_charges').select('id').eq('lease_id', lease.id);
  check('rls_other_manager_no_charges', (bSees.data ?? []).length === 0);
  const bBal = await b.client.from('finance_tenant_balances').select('tenant_id').eq('tenant_id', tenant);
  check('rls_other_manager_no_balance', (bBal.data ?? []).length === 0);
  const anonCharges = await anon.from('billing_charges').select('id').limit(1);
  check('anon_no_charges', !!anonCharges.error || (anonCharges.data ?? []).length === 0);
  const anonRpc = await anon.rpc('finance_record_receipt', receiptArgs(`fin-${suffix}-9`, null, null, 1));
  check('anon_rpc_denied', !!anonRpc.error);

  const { data: audit } = await a.client.from('financial_audit_log').select('entity_type, action').eq('entity_id', r1.data);
  check('audit_trail_receipt', (audit ?? []).some((x) => x.action === 'insert') && (audit ?? []).some((x) => x.action === 'update'));
  const auditWrite = await a.client.from('financial_audit_log').delete().eq('entity_id', r1.data).select('id');
  check('audit_immutable', !!auditWrite.error || (auditWrite.data ?? []).length === 0);

  // Instruments / checks / standing orders RLS
  const chk = await a.client
    .from('checks')
    .insert({ manager_id: a.id, tenant_id: tenant, lease_id: lease.id, check_number: '1001', amount: 5000, due_date: `${year}-04-10` })
    .select('id')
    .single();
  check('check_insert_owner', !chk.error, chk.error?.message);
  const bChecks = await b.client.from('checks').select('id').eq('id', chk.data?.id ?? '');
  check('check_hidden_from_other', (bChecks.data ?? []).length === 0);
  const so = await a.client
    .from('standing_orders')
    .insert({ manager_id: a.id, tenant_id: tenant, lease_id: lease.id, kind: 'bank_standing_order', amount: 5000, billing_day: 10 })
    .select('status')
    .single();
  check('standing_order_documented_default', so.data?.status === 'documented', so.error?.message);
  const bSo = await b.client.from('standing_orders').insert({ manager_id: b.id, tenant_id: tenant, kind: 'bank_standing_order' });
  check('standing_order_foreign_tenant_denied', errIs(bSo, 'finance_tenant_not_owned'));

  // Legacy data untouched
  const { data: leaseAfter } = await admin.from('leases').select('monthly_rent').eq('id', lease.id).single();
  check('lease_rent_unchanged', Number(leaseAfter.monthly_rent) === 5000);

  // Charge catalog
  const cat = await a.client
    .from('charge_catalog_items')
    .insert({ manager_id: a.id, label: `QA Cat ${suffix}`, category: 'management_fee', default_amount: 250, default_frequency: 'one_time' })
    .select('id')
    .single();
  check('catalog_item_insert', !cat.error, cat.error?.message);
  const bCat = await b.client.from('charge_catalog_items').select('id').eq('id', cat.data?.id ?? '');
  check('catalog_hidden_from_other', (bCat.data ?? []).length === 0);

  // Property meters (if draft applied)
  const meter = await a.client
    .from('property_meters')
    .insert({ manager_id: a.id, property_id: prop.id, kind: 'water', meter_number: `M-${suffix}` })
    .select('id')
    .single();
  check('meter_insert', !meter.error, meter.error?.message);
  if (!meter.error && meter.data?.id) {
    const rd = await a.client
      .from('meter_readings')
      .insert({
        manager_id: a.id,
        meter_id: meter.data.id,
        previous_reading: 100,
        current_reading: 110,
        reading_date: `${year}-01-15`,
        tariff_per_unit: 5,
        amount: 50,
        status: 'draft',
      })
      .select('consumption, status')
      .single();
    check('meter_reading_consumption', rd.data?.consumption === 10 && rd.data?.status === 'draft', rd.error?.message);
    await admin.from('meter_readings').delete().eq('meter_id', meter.data.id);
    await admin.from('property_meters').delete().eq('id', meter.data.id);
  }

  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `U-${suffix}`, broker_id: a.id })
    .select('id')
    .single();
  await admin.from('leases').update({ unit_id: unit?.id }).eq('id', lease.id);
  let meterChargeIds = [];
  if (unit?.id) {
    const m2 = await a.client
      .from('property_meters')
      .insert({ manager_id: a.id, property_id: prop.id, unit_id: unit.id, kind: 'electricity', meter_number: `E-${suffix}` })
      .select('id')
      .single();
    const rd2 = await a.client
      .from('meter_readings')
      .insert({
        manager_id: a.id,
        meter_id: m2.data.id,
        previous_reading: 0,
        current_reading: 100,
        reading_date: `${year}-02-01`,
        tariff_per_unit: 1.5,
        amount: 150,
        status: 'confirmed',
      })
      .select('id')
      .single();
    const charged = await a.client.rpc('finance_charge_meter_reading', { p_reading_id: rd2.data.id });
    check('meter_reading_charge_rpc', !charged.error && (charged.data ?? []).length === 1, charged.error?.message);
    meterChargeIds = charged.data ?? [];
    const dup = await a.client.rpc('finance_charge_meter_reading', { p_reading_id: rd2.data.id });
    check('meter_double_charge_denied', !!dup.error);
    const sub = await a.client
      .from('lease_ancillary_subscriptions')
      .insert({ manager_id: a.id, lease_id: lease.id, catalog_item_id: cat.data.id, billing_day: 5 })
      .select('id')
      .single();
    check('lease_ancillary_sub', !sub.error, sub.error?.message);
    const anc = await a.client.rpc('finance_generate_ancillary_charges', { p_lease_id: lease.id, p_month: `${year}-03-01` });
    check('ancillary_generate', !anc.error && Number(anc.data) >= 1, anc.error?.message);
    const ancDup = await a.client.rpc('finance_generate_ancillary_charges', { p_lease_id: lease.id, p_month: `${year}-03-01` });
    check('ancillary_idempotent', Number(ancDup.data) === 0);
    await admin.from('billing_charges').delete().in('id', meterChargeIds);
    await admin.from('meter_readings').delete().eq('meter_id', m2.data.id);
    await admin.from('property_meters').delete().eq('id', m2.data.id);
    await admin.from('lease_ancillary_subscriptions').delete().eq('lease_id', lease.id);
  }

  // Cleanup (service role)
  await admin.from('payment_allocations').delete().in('receipt_id', [r1.data, credit.data].filter(Boolean));
  await admin.from('payment_receipts').delete().eq('manager_id', a.id);
  await admin.from('billing_charges').delete().eq('manager_id', a.id);
  await admin.from('checks').delete().eq('manager_id', a.id);
  await admin.from('standing_orders').delete().eq('manager_id', a.id);
  await admin.from('charge_catalog_items').delete().eq('manager_id', a.id);
  await admin.from('lease_ancillary_subscriptions').delete().eq('manager_id', a.id);
  await admin.from('property_units').delete().eq('property_id', prop.id);
  await admin.from('financial_audit_log').delete().eq('manager_id', a.id);
  await admin.from('leases').delete().eq('id', lease.id);
  await admin.from('tenants').delete().in('id', [tenant, otherTenant]);
  await admin.from('properties').delete().eq('id', prop.id);
  await admin.auth.admin.deleteUser(a.id);
  await admin.auth.admin.deleteUser(b.id);
}

run()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}${v === 'PASS' ? '' : `  ${v}`}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
