import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test('shared meter: equal split UI→DB for 2 units', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = suffix();
  const admin = serviceClient();
  const broker = await createUser('broker', `shm-${tag}`);
  const { data: prop } = await admin
    .from('properties')
    .insert({ title: `משותף ${tag}`, broker_id: broker.id, owner_id: broker.id, created_by: broker.id, visibility: 'private', featured: false, price: 1 })
    .select('id')
    .single();
  const unitIds = [];
  const tenantIds = [];
  for (let i = 0; i < 2; i++) {
    const { data: u } = await admin.from('property_units').insert({ property_id: prop!.id, unit_number: `${i + 1}-${tag}`, broker_id: broker.id, area_sqm: 50 }).select('id').single();
    const { data: t } = await admin.from('tenants').insert({ manager_id: broker.id, full_name: `שוכר ${i} ${tag}` }).select('id').single();
    await admin.from('leases').insert({
      property_id: prop!.id,
      unit_id: u!.id,
      tenant_id: t!.id,
      manager_id: broker.id,
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      monthly_rent: 2000,
      is_active: true,
    });
    unitIds.push(u!.id);
    tenantIds.push(t!.id);
  }

  await loginViaUi(page, broker.email);
  await page.goto(`/broker/properties/${prop!.id}?tab=payments`);
  const meters = page.getByTestId('property-meters-section');
  await meters.locator('input[type="checkbox"]').check();
  await meters.getByLabel('מספר מונה').fill(`SH-${tag}`);
  await meters.getByRole('button', { name: 'מונה' }).click();
  await meters.getByRole('button', { name: 'קריאה חדשה' }).click();
  await meters.getByLabel('קריאה קודמת', { exact: true }).fill('0');
  await meters.getByLabel('קריאה חדשה', { exact: true }).fill('20');
  await meters.getByLabel('תעריף ליחידה', { exact: true }).fill('10');
  await meters.getByRole('button', { name: 'שמירת קריאה' }).click();
  await meters.getByRole('button', { name: 'אישור צריכה' }).click();
  const alloc = meters.getByTestId('meter-shared-allocation');
  await alloc.locator('select').selectOption('equal');
  await alloc.getByRole('button', { name: 'חשב חלוקה' }).click();
  await alloc.getByRole('button', { name: 'שמור הקצאות' }).click();
  await alloc.getByText('נשמר').waitFor();
  await meters.getByTestId('meter-charge-btn').click();
  await expect.poll(async () => {
    const { count } = await admin.from('billing_charges').select('id', { count: 'exact', head: true }).in('tenant_id', tenantIds);
    return count ?? 0;
  }).toBe(2);

  const { data: charges } = await admin.from('billing_charges').select('amount, tenant_id').in('tenant_id', tenantIds);
  expect(charges!.length).toBe(2);
  const sum = charges!.reduce((s, c) => s + Number(c.amount), 0);
  expect(sum).toBe(200);

  await admin.from('billing_charges').delete().eq('property_id', prop!.id);
  await admin.from('properties').delete().eq('id', prop!.id);
});