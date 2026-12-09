import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

export const LOCAL_E2E_PASSWORD = 'LocalE2E!2026Aa';

export type DocumentsE2EFixture = {
  suffix: string;
  brokerEmail: string;
  brokerPassword: string;
  brokerId: string;
  intruderEmail: string;
  partnerEmail: string;
  tenantId: string;
  tenantName: string;
  propertyId: string;
  propertyTitle: string;
  historicalStoragePath: string;
};

/** Broker + property + tenant + active lease; partner share; second broker without access. */
export async function seedLocalDocumentsFixture(): Promise<DocumentsE2EFixture> {
  const suffix = randomBytes(4).toString('hex');
  const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });

  const brokerEmail = `vault-broker-${suffix}@test.local`;
  const partnerEmail = `vault-partner-${suffix}@test.local`;
  const intruderEmail = `vault-intruder-${suffix}@test.local`;
  const pw = LOCAL_E2E_PASSWORD;

  for (const { email, role } of [
    { email: brokerEmail, role: 'broker' },
    { email: partnerEmail, role: 'partner' },
    { email: intruderEmail, role: 'broker' },
  ]) {
    const { error } = await createClient(LOCAL_URL, LOCAL_ANON).auth.signUp({
      email,
      password: pw,
      options: { data: { role, full_name: email.split('@')[0] } },
    });
    if (error && !error.message.includes('already')) throw error;
  }

  const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email: brokerEmail, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;
  if (!brokerId) throw new Error('broker id missing');

  const propertyTitle = `כספת-E2E-${suffix}`;
  const tenantName = `שוכר בדיקה ${suffix}`;

  const { data: prop, error: propErr } = await broker
    .from('properties')
    .insert({
      title: propertyTitle,
      address: 'רחוב בדיקה 1',
      city: 'תל אביב',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
    })
    .select('id')
    .single();
  if (propErr || !prop) throw propErr ?? new Error('property');

  const { data: unit, error: unitErr } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `V-${suffix}`, unit_status: 'occupied' })
    .select('id')
    .single();
  if (unitErr || !unit) throw unitErr ?? new Error('unit');

  const { data: ten, error: tenErr } = await admin
    .from('tenants')
    .insert({
      manager_id: brokerId,
      full_name: tenantName,
      phone: `054${suffix.slice(0, 7)}`,
      tenant_type: 'sole_proprietor',
      status: 'active',
    })
    .select('id')
    .single();
  if (tenErr || !ten) throw tenErr ?? new Error('tenant');

  await admin.from('leases').insert({
    manager_id: brokerId,
    property_id: prop.id,
    unit_id: unit.id,
    tenant_id: ten.id,
    start_date: '2025-01-01',
    end_date: '2026-12-31',
    monthly_rent: 4500,
    is_active: true,
  });

  const partner = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
  await partner.auth.signInWithPassword({ email: partnerEmail, password: pw });
  const partnerId = (await partner.auth.getUser()).data.user?.id;
  if (!partnerId) throw new Error('partner id');

  await admin.from('property_shares').insert({
    property_id: prop.id,
    shared_with: partnerId,
    shared_by: brokerId,
    permission_level: 'view',
  });

  const historicalStoragePath = `${brokerId}/${prop.id}/${ten.id}/id-doc/hist-${suffix}.png`;
  const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
    type: 'image/png',
  });
  await broker.storage.from('tenant-documents').upload(historicalStoragePath, png, { upsert: true });

  return {
    suffix,
    brokerEmail,
    brokerPassword: pw,
    brokerId,
    intruderEmail,
    partnerEmail,
    tenantId: ten.id,
    tenantName,
    propertyId: prop.id,
    propertyTitle,
    historicalStoragePath,
  };
}

export async function assertNoOrphanStorage(prefix: string): Promise<void> {
  const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });
  const { data, error } = await admin.storage.from('tenant-documents').list(prefix.split('/')[0] ?? '', {
    limit: 100,
    search: prefix.split('/').pop(),
  });
  if (error) throw error;
  const orphans = (data ?? []).filter((o) => o.name?.includes('orphan-fail'));
  if (orphans.length > 0) throw new Error(`orphan files remain: ${orphans.map((o) => o.name).join(',')}`);
}