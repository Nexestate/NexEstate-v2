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

export type LeaseRenewalFixture = {
  brokerEmail: string;
  tenantName: string;
  propertyTitle: string;
  previousLeaseId: string;
};

export async function seedLeaseRenewalFixture(): Promise<LeaseRenewalFixture> {
  const suffix = randomBytes(4).toString('hex');
  const email = `renew-ui-${suffix}@test.local`;
  const pw = LOCAL_E2E_PASSWORD;
  const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });

  await createClient(LOCAL_URL, LOCAL_ANON).auth.signUp({
    email,
    password: pw,
    options: { data: { role: 'broker' } },
  });
  const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id!;

  const propertyTitle = `חידוש-${suffix}`;
  const tenantName = `שוכר חידוש ${suffix}`;
  const end = new Date();
  end.setDate(end.getDate() + 45);
  const endStr = end.toISOString().slice(0, 10);

  const { data: prop } = await broker
    .from('properties')
    .insert({
      title: propertyTitle,
      address: 'רחוב 1',
      city: 'תל אביב',
      broker_id: brokerId,
      owner_id: brokerId,
      price: 1,
    })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop!.id, unit_number: `RU-${suffix}`, unit_status: 'occupied' })
    .select('id')
    .single();
  const { data: ten } = await admin
    .from('tenants')
    .insert({ manager_id: brokerId, full_name: tenantName, phone: `053${suffix.slice(0, 7)}` })
    .select('id')
    .single();
  const { data: lease } = await admin
    .from('leases')
    .insert({
      manager_id: brokerId,
      property_id: prop!.id,
      unit_id: unit!.id,
      tenant_id: ten!.id,
      start_date: '2024-01-01',
      end_date: endStr,
      monthly_rent: 4800,
      is_active: true,
    })
    .select('id')
    .single();

  return {
    brokerEmail: email,
    tenantName,
    propertyTitle,
    previousLeaseId: lease!.id as string,
  };
}