#!/usr/bin/env node
/** Shared-meter QA: 2/5/10 units, equal/by_area splits, rounding, duplicate charge block. */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, LOCAL_ANON_KEY } from './integration-env.mjs';
function computeMeterShares(method, rows) {
  if (method === 'equal') {
    const each = Math.round((10000 / rows.length)) / 100;
    let allocated = 0;
    return rows.map((r, i) => {
      const pct = i === rows.length - 1 ? Math.round((100 - allocated) * 100) / 100 : each;
      allocated += pct;
      return { ...r, sharePercent: pct };
    });
  }
  if (method === 'by_area') {
    const total = rows.reduce((s, r) => s + (r.areaSqm ?? 0), 0);
    let allocated = 0;
    return rows.map((r, i) => {
      if (i === rows.length - 1) return { ...r, sharePercent: Math.round((100 - allocated) * 100) / 100 };
      const pct = Math.round(((r.areaSqm ?? 0) / total) * 10000) / 100;
      allocated += pct;
      return { ...r, sharePercent: pct };
    });
  }
  return rows.map((r) => ({ ...r, sharePercent: 0 }));
}
function validateShareTotal(rows) {
  const sum = Math.round(rows.reduce((s, r) => s + r.sharePercent, 0) * 100) / 100;
  if (Math.abs(sum - 100) > 0.02) return 'bad sum';
  return null;
}

const suffix = randomBytes(3).toString('hex');
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const results = {};
const check = (n, ok, d = '') => { results[n] = ok ? 'PASS' : `FAIL ${d}`; };

async function brokerClient() {
  const email = `meter-qa-${suffix}-${randomBytes(2).toString('hex')}@test.local`;
  const pw = 'LocalTest!2026Aa';
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  const c = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await c.auth.signInWithPassword({ email, password: pw });
  return { id: data.user.id, client: c };
}

async function setupUnits(brokerId, propId, n) {
  const units = [];
  for (let i = 0; i < n; i++) {
    const { data: u } = await admin
      .from('property_units')
      .insert({ property_id: propId, unit_number: `U${i}-${suffix}`, broker_id: brokerId, area_sqm: 20 + i * 5 })
      .select('id, area_sqm')
      .single();
    const { data: t } = await admin.from('tenants').insert({ manager_id: brokerId, full_name: `T${i} ${suffix}` }).select('id').single();
    const { data: l } = await admin
      .from('leases')
      .insert({
        property_id: propId,
        unit_id: u.id,
        tenant_id: t.id,
        manager_id: brokerId,
        start_date: '2026-01-01',
        end_date: '2026-12-31',
        monthly_rent: 1000,
        is_active: true,
      })
      .select('id')
      .single();
    units.push({ unitId: u.id, tenantId: t.id, leaseId: l.id, areaSqm: Number(u.area_sqm) });
  }
  return units;
}

async function chargeShared(broker, propId, units, method) {
  const targets = units.map((u, i) => ({
    unitId: u.unitId,
    tenantId: u.tenantId,
    leaseId: u.leaseId,
    unitNumber: String(i),
    areaSqm: u.areaSqm,
  }));
  const shares = computeMeterShares(method, targets);
  if (validateShareTotal(shares)) throw new Error(validateShareTotal(shares));
  const { data: m } = await broker.client
    .from('property_meters')
    .insert({ manager_id: broker.id, property_id: propId, kind: 'water', meter_number: `SM-${method}-${units.length}-${suffix}`, is_shared: true })
    .select('id')
    .single();
  const { data: rd } = await broker.client
    .from('meter_readings')
    .insert({
      manager_id: broker.id,
      meter_id: m.id,
      previous_reading: 0,
      current_reading: 100,
      reading_date: '2026-03-01',
      tariff_per_unit: 1.1,
      status: 'confirmed',
    })
    .select('id')
    .single();
  await broker.client.from('meter_reading_allocations').insert(
    shares.map((s) => ({
      manager_id: broker.id,
      reading_id: rd.id,
      tenant_id: s.tenantId,
      lease_id: s.leaseId,
      unit_id: s.unitId,
      share_percent: s.sharePercent,
    })),
  );
  const charged = await broker.client.rpc('finance_charge_meter_reading', { p_reading_id: rd.id });
  if (charged.error) throw charged.error;
  const { data: amounts } = await admin.from('billing_charges').select('amount').in('id', charged.data ?? []);
  const sum = (amounts ?? []).reduce((s, r) => s + Number(r.amount), 0);
  const expected = 110; // 100 * 1.1
  check(`shared_${method}_${units.length}_rounding`, Math.abs(sum - expected) < 0.02, `sum=${sum}`);
  const dup = await broker.client.rpc('finance_charge_meter_reading', { p_reading_id: rd.id });
  check(`shared_${method}_${units.length}_no_dup`, !!dup.error);
  return { meterId: m.id, readingId: rd.id };
}

async function run() {
  for (const n of [2, 5, 10]) {
    const equal = computeMeterShares(
      'equal',
      Array.from({ length: n }, (_, i) => ({
        unitId: `u${i}`,
        tenantId: `t${i}`,
        leaseId: `l${i}`,
        unitNumber: String(i),
        areaSqm: 10,
      })),
    );
    check(`vitest_equal_${n}`, validateShareTotal(equal) === null);
  }

  const broker = await brokerClient();
  const { data: prop } = await admin
    .from('properties')
    .insert({ title: `Meter QA ${suffix}`, owner_id: broker.id, broker_id: broker.id })
    .select('id')
    .single();

  for (const n of [2, 5, 10]) {
    const units = await setupUnits(broker.id, prop.id, n);
    await chargeShared(broker, prop.id, units, 'equal');
    const units2 = await setupUnits(broker.id, prop.id, n);
    await chargeShared(broker, prop.id, units2, 'by_area');
  }

  const other = await brokerClient();
  const { data: foreign } = await admin.from('billing_charges').select('id').eq('manager_id', broker.id).limit(1);
  const peek = await other.client.from('billing_charges').select('id').eq('id', foreign?.[0]?.id ?? '');
  check('rls_meter_charges_isolated', (peek.data ?? []).length === 0);

  await admin.from('billing_charges').delete().eq('manager_id', broker.id);
  await admin.auth.admin.deleteUser(broker.id);
  await admin.auth.admin.deleteUser(other.id);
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