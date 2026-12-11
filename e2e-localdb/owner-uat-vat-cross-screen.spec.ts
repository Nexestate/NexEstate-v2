import { expect, test, type Page } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const SCREENSHOT_DIR = 'test-results/vat-cross-screen';

test.describe.serial('Owner UAT — VAT cross-screen consistency', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  let unitGrossId = '';
  let unitNetId = '';
  const year = new Date().getFullYear();
  const tenantGross = `שוכר ברוטו ${tag}`;
  const tenantNet = `שוכר נטו ${tag}`;

  test.beforeAll(async () => {
    broker = await createUser('broker', `vat-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `VAT QA ${tag}`,
        address: 'רחוב מע״מ 1',
        city: 'תל אביב',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
      })
      .select('id')
      .single();
    if (error) throw error;
    propertyId = prop.id;

    const u1 = await admin
      .from('property_units')
      .insert({
        property_id: propertyId,
        broker_id: broker.id,
        unit_number: `G${tag}`,
        unit_status: 'occupied',
        monthly_rent: 1600,
      })
      .select('id')
      .single();
    unitGrossId = u1.data!.id;

    const u2 = await admin
      .from('property_units')
      .insert({
        property_id: propertyId,
        broker_id: broker.id,
        unit_number: `N${tag}`,
        unit_status: 'occupied',
        monthly_rent: 1180,
      })
      .select('id')
      .single();
    unitNetId = u2.data!.id;

    const t1 = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, broker_id: broker.id, full_name: tenantGross })
      .select('id')
      .single();
    const t2 = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, broker_id: broker.id, full_name: tenantNet })
      .select('id')
      .single();

    await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unitGrossId,
      tenant_id: t1.data!.id,
      manager_id: broker.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      monthly_rent: 1600,
      include_vat: true,
      vat_rate: 18,
      monthly_rent_amount_basis: 'gross',
      is_active: true,
    });

    await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unitNetId,
      tenant_id: t2.data!.id,
      manager_id: broker.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      monthly_rent: 1000,
      include_vat: true,
      vat_rate: 18,
      monthly_rent_amount_basis: 'net',
      is_active: true,
    });
  });

  test.afterAll(async () => {
    await admin.from('leases').delete().eq('property_id', propertyId);
    await admin.from('tenants').delete().ilike('full_name', `%${tag}%`);
    await admin.from('property_units').delete().eq('property_id', propertyId);
    await admin.from('properties').delete().eq('id', propertyId);
  });

  async function assertNoDoubleVat(page: Page, step: string) {
    const body = await page.locator('main').innerText();
    expect(body, `${step} must not show double-VAT 1,888`).not.toMatch(/1[\s,.]?888/);
  }

  async function assertPortfolioGrossIncome(page: Page) {
    await expect
      .poll(async () => await page.locator('main').innerText(), { timeout: 20_000 })
      .toMatch(/2[\s,.]?780/);
    await assertNoDoubleVat(page, 'portfolio income');
  }

  async function shot(page: Page, name: string) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png`, fullPage: true });
  }

  test('gross ₪1,600 and net ₪1,000→₪1,180 on key broker screens', async ({ page }) => {
    await loginViaUi(page, broker.email);

    await page.goto('/broker/properties');
    await page.getByPlaceholder(/חיפוש/).fill(`VAT QA ${tag}`);
    await assertPortfolioGrossIncome(page);
    await shot(page, `${tag}-02-properties`);

    await page.goto(`/broker/properties/${propertyId}?tab=units`);
    await expect
      .poll(async () => await page.locator('main').innerText(), { timeout: 15_000 })
      .toMatch(/1[\s,.]?600/);
    expect(await page.locator('main').innerText()).toMatch(/1[\s,.]?180/);
    await assertNoDoubleVat(page, 'units');
    await shot(page, `${tag}-04-units`);

    await page.goto('/broker/leases');
    await page.getByPlaceholder(/חיפוש/).fill(tag);
    await expect(page.locator('main')).toContainText(/1[\s,.]?600/);
    await expect(page.locator('main')).toContainText(/1[\s,.]?180/);
    await assertNoDoubleVat(page, 'leases');
    await shot(page, `${tag}-06-leases`);

    await page.goto('/broker/tenants');
    await page.getByPlaceholder(/חיפוש שוכר/).fill(tag);
    await assertNoDoubleVat(page, 'tenants');
    await shot(page, `${tag}-05-tenants`);

    await page.goto('/broker');
    await expect(page.locator('main')).not.toHaveText('', { timeout: 15_000 });
    await shot(page, `${tag}-01-dashboard`);

    await page.goto('/broker/reports');
    await shot(page, `${tag}-07-reports`);
  });

  test('basis persisted in DB for gross and net leases', async () => {
    const { data: rows } = await admin
      .from('leases')
      .select('monthly_rent, monthly_rent_amount_basis, include_vat')
      .eq('property_id', propertyId);
    expect(rows?.find((r) => Number(r.monthly_rent) === 1600)?.monthly_rent_amount_basis).toBe('gross');
    expect(rows?.find((r) => Number(r.monthly_rent) === 1000)?.monthly_rent_amount_basis).toBe('net');
  });
});