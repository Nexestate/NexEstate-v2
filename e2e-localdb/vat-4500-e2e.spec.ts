import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

/**
 * Dedicated ₪4,500 gross VAT verification (owner UAT) against Supabase Local only.
 * Covers: UI create → DB basis, cross-screen display in both VAT modes, edit persistence,
 * unknown basis never auto-classified, historical 17% rate, VAT-exempt lease, ledger charges, mobile widths.
 */
const OUT = evidencePath('audit', 'after', 'vat');
const amount = (n: string) => new RegExp(n.replace(',', '[\\s,.]?'));
const DOUBLE_VAT_4500 = /5[\s,.]?310/;

test.describe.serial('VAT ₪4,500 gross — end to end (Supabase Local)', () => {
  const tag = suffix();
  const admin = serviceClient();
  const year = new Date().getFullYear();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  /** Tenant names may contain letters only. */
  const alpha = tag.replace(/[0-9]/g, (d) => 'ghijklmnop'[Number(d)]);
  const names = {
    gross: `שוכר ברוטו ${alpha}`,
    unknown: `שוכר בסיס לא ידוע ${alpha}`,
    historical: `שוכר היסטורי ${alpha}`,
    net18: `שוכר נטו שמונה עשרה ${alpha}`,
    exempt: `שוכר פטור ${alpha}`,
  };

  async function seedUnit(unitNumber: string, rent: number, occupied: boolean) {
    const { data, error } = await admin
      .from('property_units')
      .insert({
        property_id: propertyId,
        broker_id: broker.id,
        unit_number: unitNumber,
        unit_status: occupied ? 'occupied' : 'available',
        monthly_rent: rent,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data.id as string;
  }

  async function seedLease(name: string, unitId: string, lease: Record<string, unknown>) {
    const { data: t, error: te } = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, broker_id: broker.id, full_name: name })
      .select('id')
      .single();
    if (te) throw te;
    const { error } = await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unitId,
      tenant_id: t.id,
      manager_id: broker.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      is_active: true,
      ...lease,
    });
    if (error) throw error;
  }

  async function leaseOf(name: string) {
    const { data: t } = await admin.from('tenants').select('id').eq('full_name', name).single();
    const { data } = await admin
      .from('leases')
      .select('id, monthly_rent, include_vat, vat_rate, monthly_rent_amount_basis')
      .eq('tenant_id', t!.id)
      .single();
    return data!;
  }

  async function setVatMode(page: Page, includingVat: boolean) {
    const toggle = page.getByRole('checkbox', { name: 'כולל מע״מ' }).first();
    if ((await toggle.isChecked()) !== includingVat) await toggle.click();
    await expect(toggle).toBeChecked({ checked: includingVat });
  }

  async function openTenantEdit(page: Page, name: string) {
    await page.goto('/broker/tenants');
    await page.getByPlaceholder(/חיפוש שוכר/).fill(name);
    await page.getByText(name).locator('visible=true').first().click();
    await page.getByRole('dialog', { name: 'פרטי שוכר' }).getByRole('button', { name: 'עריכה' }).click();
    const edit = page.getByRole('dialog', { name: 'עריכת שוכר' });
    await expect(edit.getByLabel('טלפון')).toBeVisible();
    return edit;
  }

  test.beforeAll(async () => {
    mkdirSync(OUT, { recursive: true });
    broker = await createUser('broker', `vat45-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `VAT 4500 ${tag}`,
        address: 'רחוב המע״מ 45',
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

    await seedUnit('4', 4500, false);
    await seedLease(names.unknown, await seedUnit('U', 4500, true), {
      monthly_rent: 4500,
      include_vat: true,
      vat_rate: 18,
      monthly_rent_amount_basis: 'unknown',
    });
    await seedLease(names.historical, await seedUnit('H', 1000, true), {
      monthly_rent: 1000,
      include_vat: true,
      vat_rate: 17,
      monthly_rent_amount_basis: 'net',
    });
    await seedLease(names.net18, await seedUnit('N', 1180, true), {
      monthly_rent: 1000,
      include_vat: true,
      vat_rate: 18,
      monthly_rent_amount_basis: 'net',
    });
    await seedLease(names.exempt, await seedUnit('E', 4500, true), {
      monthly_rent: 4500,
      include_vat: false,
      vat_rate: null,
      monthly_rent_amount_basis: 'gross',
    });
  });

  test('create tenant + lease through the UI: ₪4,500 entered as gross persists as gross at 18%', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto(`/broker/properties/${propertyId}?tab=tenants`);
    await page.getByRole('button', { name: 'הוסף שוכר' }).click();
    const dlg = page.getByRole('dialog', { name: 'שוכר חדש — נכס מנוהל' });
    await dlg.getByLabel('שם מלא').fill(names.gross);
    await dlg.getByLabel('ת.ז.').fill('000000018');
    await dlg.getByLabel('יחידה בנכס').selectOption({ label: '4' });
    await dlg.getByLabel('תאריך התחלה').fill(`${year}-01-01`);
    await dlg.getByLabel('תאריך סיום').fill(`${year}-12-31`);
    await dlg.getByRole('textbox', { name: 'שכ"ד חודשי' }).fill('4500');
    await dlg.getByRole('checkbox', { name: 'חוזה חייב במע״מ' }).check();
    await expect(dlg.getByRole('checkbox', { name: 'הסכום שהוזן למעלה כולל מע״מ' })).toBeChecked();
    await expect(dlg.getByLabel('שיעור מע״מ (%)')).toHaveValue('18');
    await expect(dlg).toContainText(amount('3,814'));
    await expect(dlg).not.toContainText(DOUBLE_VAT_4500);
    await page.screenshot({ path: `${OUT}/create-form-1280.png` });
    await dlg.getByRole('button', { name: 'שמור שוכר וחוזה' }).click();
    await expect(dlg).toBeHidden({ timeout: 20_000 });

    const lease = await leaseOf(names.gross);
    expect(Number(lease.monthly_rent)).toBe(4500);
    expect(lease.include_vat).toBe(true);
    expect(Number(lease.vat_rate)).toBe(18);
    expect(lease.monthly_rent_amount_basis).toBe('gross');
  });

  test('leases screen: gross mode ₪4,500, net mode ₪3,814; 17% net ₪1,000 → ₪1,170; 18% net ₪1,000 → ₪1,180; exempt stays ₪4,500', async ({
    page,
  }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/leases');
    await page.getByPlaceholder(/חיפוש/).fill(alpha);
    const main = page.locator('main');
    const row = (name: string) => main.locator('tr, li, [role="row"], article').filter({ hasText: name }).first();

    await setVatMode(page, true);
    await expect(row(names.gross)).toContainText(amount('4,500'));
    await expect(row(names.historical)).toContainText(amount('1,170'));
    await expect(row(names.historical)).not.toContainText(amount('1,180'));
    await expect(row(names.net18)).toContainText(amount('1,180'));
    await expect(row(names.exempt)).toContainText(amount('4,500'));
    await expect(main).not.toContainText(DOUBLE_VAT_4500);
    await page.screenshot({ path: `${OUT}/leases-gross-1280.png`, fullPage: true });

    await setVatMode(page, false);
    await expect(row(names.gross)).toContainText(amount('3,814'));
    await expect(row(names.historical)).toContainText(amount('1,000'));
    await expect(row(names.net18)).toContainText(amount('1,000'));
    await expect(row(names.exempt)).toContainText(amount('4,500'));
    await page.screenshot({ path: `${OUT}/leases-net-1280.png`, fullPage: true });
    await setVatMode(page, true);
  });

  test('editing an unrelated tenant field keeps the gross basis, rate and amount', async ({ page }) => {
    await loginViaUi(page, broker.email);
    const edit = await openTenantEdit(page, names.gross);
    await edit.getByLabel('טלפון').fill('0501234567');
    await edit.getByRole('button', { name: 'שמור שינויים' }).click();
    await expect(edit).toBeHidden({ timeout: 20_000 });
    const lease = await leaseOf(names.gross);
    expect(Number(lease.monthly_rent)).toBe(4500);
    expect(Number(lease.vat_rate)).toBe(18);
    expect(lease.monthly_rent_amount_basis).toBe('gross');
  });

  test('unknown basis is never auto-classified on edit; explicit choice is required', async ({ page }) => {
    await loginViaUi(page, broker.email);
    const edit = await openTenantEdit(page, names.unknown);
    await expect(edit).toContainText('בסיס המע״מ של חוזה זה לא אומת');
    await page.screenshot({ path: `${OUT}/edit-unknown-basis-1280.png` });
    await edit.getByLabel('טלפון').fill('0507654321');
    await edit.getByRole('button', { name: 'שמור שינויים' }).click();
    await expect(edit).toBeHidden({ timeout: 20_000 });
    let lease = await leaseOf(names.unknown);
    expect(lease.monthly_rent_amount_basis).toBe('unknown');
    expect(Number(lease.monthly_rent)).toBe(4500);

    const again = await openTenantEdit(page, names.unknown);
    await again.getByRole('radio', { name: 'כולל מע״מ' }).check();
    await again.getByRole('button', { name: 'שמור שינויים' }).click();
    await expect(again).toBeHidden({ timeout: 20_000 });
    lease = await leaseOf(names.unknown);
    expect(lease.monthly_rent_amount_basis).toBe('gross');
  });

  test('ledger: generated rent charge for the ₪4,500 gross lease is ₪4,500, not ₪5,310', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder(/חיפוש שוכר/).fill(names.gross);
    await page.getByText(names.gross).locator('visible=true').first().click();
    const card = page.getByRole('dialog', { name: 'פרטי שוכר' });
    await card.getByRole('button', { name: 'כספים', exact: true }).click();
    const panel = card.getByTestId('tenant-finance-panel');
    await expect(panel).toBeVisible();
    await panel.locator('input[name="rent-from"]').fill(`${year}-01-01`);
    await panel.locator('input[name="rent-to"]').fill(`${year}-02-28`);
    await panel.getByRole('button', { name: 'הפקת חיובים', exact: true }).click();
    await expect(panel.getByText('נוצרו 2 חיובי שכירות')).toBeVisible();
    await expect(panel.getByTestId('tenant-finance-charges')).toContainText(amount('4,500'));
    await expect(panel).not.toContainText(DOUBLE_VAT_4500);
    await page.screenshot({ path: `${OUT}/ledger-1280.png` });

    const lease = await leaseOf(names.gross);
    const { data: charges } = await admin
      .from('billing_charges')
      .select('amount, amount_basis, vat_rate')
      .eq('lease_id', lease.id)
      .eq('category', 'rent');
    expect(charges).toHaveLength(2);
    for (const c of charges!) {
      expect(Number(c.amount)).toBe(4500);
      expect(c.amount_basis).toBe('gross');
      expect(Number(c.vat_rate)).toBe(18);
    }
  });

  test('ledger: ₪1,000 net at 18% generates ₪1,180 charges recorded as VAT-inclusive', async () => {
    const lease = await leaseOf(names.net18);
    const { data: n, error } = await broker.client.rpc('finance_generate_rent_charges', {
      p_lease_id: lease.id,
      p_from: `${year}-01-01`,
      p_to: `${year}-02-28`,
    });
    expect(error).toBeNull();
    expect(n).toBe(2);
    const { data: charges, error: ce } = await admin
      .from('billing_charges')
      .select('amount, amount_basis, vat_rate')
      .eq('lease_id', lease.id)
      .eq('category', 'rent');
    expect(ce).toBeNull();
    expect(charges).toHaveLength(2);
    for (const c of charges!) {
      expect(Number(c.amount)).toBe(1180);
      expect(c.amount_basis).toBe('gross');
      expect(Number(c.vat_rate)).toBe(18);
    }
    const after = await leaseOf(names.net18);
    expect(Number(after.monthly_rent)).toBe(1000);
    expect(after.monthly_rent_amount_basis).toBe('net');
  });

  for (const width of [320, 360, 390, 430]) {
    test(`mobile ${width}px: leases and ledger show ₪4,500 without overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await loginViaUi(page, broker.email);
      await page.goto('/broker/leases');
      await page.getByPlaceholder(/חיפוש/).fill(names.gross);
      await setVatMode(page, true);
      await expect(page.locator('main')).toContainText(amount('4,500'));
      await expect(page.locator('main')).not.toContainText(DOUBLE_VAT_4500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${OUT}/leases-mobile-${width}.png` });

      await page.goto('/broker/tenants');
      await page.getByPlaceholder(/חיפוש שוכר/).fill(names.gross);
      await page.getByText(names.gross).locator('visible=true').first().click();
      const card = page.getByRole('dialog', { name: 'פרטי שוכר' });
      await card.getByRole('button', { name: 'כספים', exact: true }).click();
      const charges = card.getByTestId('tenant-finance-charges');
      await expect(charges).toContainText(amount('4,500'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await charges.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/ledger-mobile-${width}.png` });
    });
  }
});
