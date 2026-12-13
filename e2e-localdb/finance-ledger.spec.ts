import { expect, test, type Page } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

/** Wave 4 — Finance Phase B manual ledger UI→DB against Supabase Local. */
test.describe.serial('finance ledger UI→DB (Supabase Local)', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  let tenantId = '';
  let leaseId = '';
  const tenantName = `שוכר כספים ${tag}`;
  const year = new Date().getFullYear();

  test.beforeAll(async () => {
    broker = await createUser('broker', `fin-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({ title: `בניין כספים ${tag}`, address: 'רחוב הכספים 1', city: 'חיפה', broker_id: broker.id, owner_id: broker.id, created_by: broker.id, price: 1, visibility: 'private', featured: false })
      .select('id')
      .single();
    if (error) throw error;
    propertyId = prop.id;
    const { data: tenant, error: tErr } = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, full_name: tenantName })
      .select('id')
      .single();
    if (tErr) throw tErr;
    tenantId = tenant.id;
    const { data: lease, error: lErr } = await admin
      .from('leases')
      .insert({
        property_id: propertyId,
        tenant_id: tenantId,
        manager_id: broker.id,
        start_date: `${year}-01-01`,
        end_date: `${year}-12-31`,
        monthly_rent: 4000,
        payment_day: 5,
        is_active: true,
      })
      .select('id')
      .single();
    if (lErr) throw lErr;
    leaseId = lease.id;
  });

  test.afterAll(async () => {
    const { data: receipts } = await admin.from('payment_receipts').select('id').eq('tenant_id', tenantId);
    await admin.from('payment_allocations').delete().in('receipt_id', (receipts ?? []).map((r) => r.id));
    await admin.from('payment_receipts').delete().eq('tenant_id', tenantId);
    await admin.from('billing_charges').delete().eq('tenant_id', tenantId);
    await admin.from('checks').delete().eq('tenant_id', tenantId);
    await admin.from('financial_audit_log').delete().eq('manager_id', broker.id);
    await admin.from('leases').delete().eq('id', leaseId);
    await admin.from('tenants').delete().eq('id', tenantId);
    await admin.from('properties').delete().eq('id', propertyId);
  });

  async function openFinance(page: Page) {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.getByText(tenantName).locator('visible=true').first().click();
    const card = page.getByRole('dialog', { name: 'פרטי שוכר' });
    await card.getByRole('button', { name: 'כספים', exact: true }).click();
    const panel = card.getByTestId('tenant-finance-panel');
    await expect(panel).toBeVisible();
    return { card, panel };
  }

  const balance = async () => {
    const { data } = await admin.from('finance_tenant_balances').select('*').eq('tenant_id', tenantId).single();
    return data!;
  };

  test('generate rent charges, add ancillary charge, record partial payment with allocation', async ({ page }) => {
    const { panel } = await openFinance(page);

    await panel.locator('input[name="rent-from"]').fill(`${year}-01-01`);
    await panel.locator('input[name="rent-to"]').fill(`${year}-03-31`);
    await panel.getByRole('button', { name: 'הפקת חיובים', exact: true }).click();
    await expect(panel.getByText('נוצרו 3 חיובי שכירות')).toBeVisible();
    await panel.getByRole('button', { name: 'הפקת חיובים', exact: true }).click();
    await expect(panel.getByText('כל חיובי השכירות לתקופה כבר קיימים')).toBeVisible();

    await panel.getByRole('button', { name: 'הוספת חיוב' }).click();
    const chargeDlg = page.getByRole('dialog', { name: 'הוספת חיוב' });
    await expect(chargeDlg).toBeVisible({ timeout: 30_000 });
    await expect(chargeDlg.locator('input[name="charge-amount"]')).toBeVisible();
    await chargeDlg.locator('select[name="charge-category"]').selectOption('management_fee');
    await chargeDlg.locator('input[name="charge-amount"]').fill('200');
    await chargeDlg.locator('input[name="charge-due"]').fill(`${year}-01-05`);
    await chargeDlg.locator('input[name="charge-vat"]').fill('18');
    await chargeDlg.locator('select[name="charge-payee"]').selectOption('management');
    await expect(chargeDlg.getByText(/כולל\W*236/)).toBeVisible();
    await chargeDlg.getByRole('button', { name: 'שמירת חיוב' }).click();
    await expect(chargeDlg).toBeHidden();

    const { data: mgmt } = await admin.from('billing_charges').select('amount, amount_basis, payee_type, vat_rate').eq('tenant_id', tenantId).eq('category', 'management_fee').single();
    expect(Number(mgmt!.amount)).toBe(236);
    expect(mgmt!.payee_type).toBe('management');

    await expect(panel.getByTestId('tenant-finance-charges').locator('li')).toHaveCount(4);
    await panel.getByRole('button', { name: 'רישום תקבול' }).click();
    const rcDlg = page.getByRole('dialog', { name: 'רישום תקבול' });
    await rcDlg.locator('input[name="receipt-amount"]').fill('5000');
    await rcDlg.locator('select[name="receipt-method"]').selectOption('bit');
    await rcDlg.locator('input[name="receipt-reference"]').fill(`BIT-${tag}`);
    await rcDlg.getByRole('button', { name: 'שיוך אוטומטי (ישן קודם)' }).click();
    await expect(rcDlg.getByTestId('receipt-allocation-summary')).not.toContainText('משויך ‏0');
    await page.screenshot({ path: 'test-results/localdb/wave4-receipt-modal.png' });
    const save = rcDlg.getByRole('button', { name: 'שמירת תקבול' });
    await save.dblclick();
    await expect(rcDlg).toBeHidden();

    const { data: receipts } = await admin.from('finance_receipt_balances').select('amount, method, allocated_amount, status').eq('tenant_id', tenantId);
    expect(receipts).toHaveLength(1);
    expect(receipts![0]).toMatchObject({ method: 'bit', status: 'allocated' });
    expect(Number(receipts![0].allocated_amount)).toBe(5000);

    const { data: charges } = await admin.from('finance_charge_balances').select('category, due_date, status, remaining_amount').eq('tenant_id', tenantId).order('due_date').order('category');
    const jan = charges!.filter((c) => c.due_date === `${year}-01-05`);
    expect(jan.every((c) => c.status === 'paid')).toBe(true);
    const feb = charges!.find((c) => c.due_date === `${year}-02-05`)!;
    expect(feb.status).toBe('partially_paid');
    expect(Number(feb.remaining_amount)).toBe(4000 - (5000 - 4000 - 236));

    await expect(panel.getByTestId('tenant-finance-charges')).toContainText('שולם חלקית');
    await page.screenshot({ path: 'test-results/localdb/wave4-tenant-finance.png', fullPage: true });
  });

  test('overpayment becomes credit, later allocated; void reopens charges', async ({ page }) => {
    const { panel } = await openFinance(page);
    await panel.getByRole('button', { name: 'רישום תקבול' }).click();
    const rcDlg = page.getByRole('dialog', { name: 'רישום תקבול' });
    await rcDlg.locator('input[name="receipt-amount"]').fill('1000');
    await rcDlg.locator('select[name="receipt-method"]').selectOption('cash');
    await rcDlg.getByRole('button', { name: 'שמירת תקבול' }).click();
    await expect(rcDlg).toBeHidden();
    await expect.poll(async () => Number((await balance()).credit_amount)).toBe(1000);

    await panel.getByRole('button', { name: 'שיוך זיכוי לחיובים' }).click();
    await expect(panel.getByText('הזיכוי שויך לחיובים')).toBeVisible();
    await expect.poll(async () => Number((await balance()).credit_amount)).toBe(0);

    page.once('dialog', (d) => d.accept('הוזן בטעות'));
    await panel.getByTestId('tenant-finance-receipts').locator('li', { hasText: 'Bit' }).getByRole('button', { name: 'ביטול תקבול' }).click();
    await expect(panel.getByText('התקבול בוטל')).toBeVisible();
    const { data: voided } = await admin.from('payment_receipts').select('status, void_reason').eq('tenant_id', tenantId).eq('method', 'bit').single();
    expect(voided).toMatchObject({ status: 'void', void_reason: 'הוזן בטעות' });
    const { data: jan } = await admin.from('finance_charge_balances').select('status').eq('tenant_id', tenantId).eq('due_date', `${year}-01-05`);
    expect(jan!.some((c) => c.status === 'open')).toBe(true);
  });

  test('post-dated check is expected payment until cleared; double clear records once', async ({ page }) => {
    const { panel } = await openFinance(page);
    await panel.locator('input[name="check-number"]').fill(`7${tag}`.slice(0, 7));
    await panel.locator('input[name="check-amount"]').fill('4000');
    await panel.locator('input[name="check-due"]').fill(`${year}-04-05`);
    await panel.getByRole('button', { name: 'רישום צ׳ק' }).click();
    await expect(panel.getByText('הצ׳ק נרשם כתשלום צפוי')).toBeVisible();
    const before = await admin.from('payment_receipts').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);

    const row = panel.getByTestId('tenant-finance-checks').locator('li').first();
    await row.getByRole('button', { name: 'הופקד' }).click();
    await expect(row).toContainText('הופקד');
    await row.getByRole('button', { name: 'נפרע' }).click();
    await expect(panel.getByText('הצ׳ק נפרע ונרשם כתקבול')).toBeVisible();

    const { data: chk } = await admin.from('checks').select('id, status, cleared_date').eq('tenant_id', tenantId).single();
    expect(chk!.status).toBe('cleared');
    const after = await admin.from('payment_receipts').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);
    expect((after.count ?? 0) - (before.count ?? 0)).toBe(1);

    // Re-running the clear (e.g. retry) must not create a second receipt.
    await broker.client.rpc('finance_record_receipt', {
      p_idempotency_key: `check-cleared-${chk!.id}`,
      p_tenant_id: tenantId,
      p_lease_id: leaseId,
      p_method: 'check',
      p_amount: 4000,
      p_received_at: new Date().toISOString(),
      p_reference: 'retry',
      p_notes: null,
      p_receipt_type: 'payment',
      p_allocations: [],
    });
    const again = await admin.from('payment_receipts').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);
    expect(again.count).toBe(after.count);

    const { data: lease } = await admin.from('leases').select('monthly_rent').eq('id', leaseId).single();
    expect(Number(lease!.monthly_rent)).toBe(4000);
    await page.screenshot({ path: 'test-results/localdb/wave4-checks.png', fullPage: true });
  });

  test('finance instruments: catalog row and recurring generate UI→DB', async ({ page }) => {
    const { panel } = await openFinance(page);
    const instruments = panel.getByTestId('tenant-finance-instruments');
    await expect(instruments).toBeVisible();

    const label = `חנייה ${tag}`;
    await instruments.locator('input[name="catalog-label"]').fill(label);
    await instruments.locator('select[name="catalog-category"]').selectOption('parking');
    await instruments.getByRole('button', { name: 'הוספה לקטלוג' }).click();
    await expect.poll(async () => {
      const { count } = await admin
        .from('charge_catalog_items')
        .select('id', { count: 'exact', head: true })
        .eq('manager_id', broker.id)
        .eq('label', label);
      return count ?? 0;
    }).toBe(1);

    const { data: cat } = await admin.from('charge_catalog_items').select('id').eq('manager_id', broker.id).eq('label', label).single();
    await admin.from('charge_catalog_items').update({ default_amount: 180 }).eq('id', cat!.id);
    await broker.client.from('lease_ancillary_subscriptions').upsert({
      manager_id: broker.id,
      lease_id: leaseId,
      catalog_item_id: cat!.id,
      billing_day: 8,
      is_active: true,
    });

    await instruments.getByRole('button', { name: 'הפקת חיובי מנוי לחודש הנוכחי' }).click();
    await expect.poll(async () => {
      const { count } = await admin.from('billing_charges').select('id', { count: 'exact', head: true }).eq('lease_id', leaseId).eq('catalog_item_id', cat!.id);
      return count ?? 0;
    }).toBeGreaterThan(0);
    await page.screenshot({ path: 'test-results/localdb/wave4-catalog-recurring.png', fullPage: true });
  });
});
