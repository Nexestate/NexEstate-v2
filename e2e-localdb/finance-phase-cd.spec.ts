import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe.serial('finance Phase C/D UI→DB', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  let tenantId = '';
  let leaseId = '';
  let unitId = '';
  const tenantName = `שוכר מונים ${tag}`;
  const year = new Date().getFullYear();

  test.beforeAll(async () => {
    broker = await createUser('broker', `fm-${tag}`);
    const { data: prop } = await admin
      .from('properties')
      .insert({ title: `נכס מונים ${tag}`, broker_id: broker.id, owner_id: broker.id, created_by: broker.id, visibility: 'private', featured: false, price: 1 })
      .select('id')
      .single();
    propertyId = prop!.id;
    const { data: unit } = await admin.from('property_units').insert({ property_id: propertyId, unit_number: `1-${tag}`, broker_id: broker.id }).select('id').single();
    unitId = unit!.id;
    const { data: tenant } = await admin.from('tenants').insert({ manager_id: broker.id, full_name: tenantName }).select('id').single();
    tenantId = tenant!.id;
    const { data: lease } = await admin
      .from('leases')
      .insert({
        property_id: propertyId,
        unit_id: unitId,
        tenant_id: tenantId,
        manager_id: broker.id,
        start_date: `${year}-01-01`,
        end_date: `${year}-12-31`,
        monthly_rent: 3000,
        payment_day: 5,
        is_active: true,
      })
      .select('id')
      .single();
    leaseId = lease!.id;
  });

  test.afterAll(async () => {
    await admin.from('billing_charges').delete().eq('property_id', propertyId);
    await admin.from('meter_readings').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await admin.from('property_meters').delete().eq('property_id', propertyId);
    await admin.from('lease_ancillary_subscriptions').delete().eq('lease_id', leaseId);
    await admin.from('charge_catalog_items').delete().eq('manager_id', broker.id);
    await admin.from('leases').delete().eq('id', leaseId);
    await admin.from('tenants').delete().eq('id', tenantId);
    await admin.from('property_units').delete().eq('property_id', propertyId);
    await admin.from('properties').delete().eq('id', propertyId);
  });

  test('property finance panel: meter reading confirm and charge', async ({ page }) => {
    test.setTimeout(120_000);
    await loginViaUi(page, broker.email);
    await page.goto(`/broker/properties/${propertyId}?tab=payments`);
    const panel = page.getByTestId('property-finance-panel');
    await expect(panel).toBeVisible();
    const meters = page.getByTestId('property-meters-section');
    await expect(meters).toBeVisible();

    await meters.getByLabel('מספר מונה').fill(`WM-${tag}`);
    await meters.getByRole('button', { name: 'מונה' }).click();
    await expect.poll(async () => {
      const { data: m } = await admin.from('property_meters').select('unit_id').eq('property_id', propertyId).eq('meter_number', `WM-${tag}`).single();
      return m?.unit_id ?? '';
    }).toBe(unitId);

    await meters.getByRole('button', { name: 'קריאה חדשה' }).click();
    await meters.getByLabel('קריאה קודמת', { exact: true }).fill('10');
    await meters.getByLabel('קריאה חדשה', { exact: true }).fill('25');
    await meters.getByLabel('תעריף ליחידה', { exact: true }).fill('2');
    await meters.getByRole('button', { name: 'שמירת קריאה' }).click();

    await meters.getByRole('button', { name: 'אישור צריכה' }).click();
    await expect(meters.getByTestId('meter-charge-btn')).toBeVisible();
    await meters.getByTestId('meter-charge-btn').click();
    await expect(meters.getByText('חויב').first()).toBeVisible({ timeout: 15_000 });

    const { data: meterRow } = await admin.from('property_meters').select('id').eq('property_id', propertyId).eq('meter_number', `WM-${tag}`).single();
    await expect.poll(async () => {
      const { data } = await admin.from('meter_readings').select('status, charge_id, amount').eq('meter_id', meterRow!.id).order('reading_date', { ascending: false }).limit(1);
      return data?.[0]?.status === 'charged' ? data[0].charge_id : '';
    }).not.toBe('');
    const { data: reading } = await admin.from('meter_readings').select('charge_id, amount').eq('meter_id', meterRow!.id).single();
    const { data: charge } = await admin.from('billing_charges').select('amount, tenant_id, category').eq('id', reading!.charge_id!).single();
    expect(charge!.tenant_id).toBe(tenantId);
    expect(charge!.category).toBe('electricity');
    expect(Number(charge!.amount)).toBe(30);

    await expect(meters.getByTestId('meter-charge-btn')).toHaveCount(0);

    await page.screenshot({ path: 'test-results/localdb/finance-meter-charge.png', fullPage: true });
  });

});