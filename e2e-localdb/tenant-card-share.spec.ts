import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

/** Wave 3 — secure tenant card share UI→DB against Supabase Local. */
test.describe.serial('tenant card share UI→DB (Supabase Local)', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  let tenantId = '';
  const tenantName = `שוכר שיתוף ${tag}`;
  let shareUrl = '';

  test.beforeAll(async () => {
    broker = await createUser('broker', `shr-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({ title: `בניין שיתוף ${tag}`, address: 'רחוב השיתוף 5', city: 'חיפה', broker_id: broker.id, owner_id: broker.id, price: 1, visibility: 'private', featured: false })
      .select('id')
      .single();
    if (error) throw error;
    propertyId = prop.id;
    const { data: tenant, error: tErr } = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, full_name: tenantName, email: `s-${tag}@test.local`, phone: '0502222222', id_number: '000000026', notes: `הערה פנימית ${tag}` })
      .select('id')
      .single();
    if (tErr) throw tErr;
    tenantId = tenant.id;
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: broker.id, unit_number: `S${tag}`, unit_status: 'occupied', monthly_rent: 3500 })
      .select('id')
      .single();
    await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unit!.id,
      tenant_id: tenantId,
      manager_id: broker.id,
      start_date: '2026-01-01',
      end_date: '2027-06-30',
      monthly_rent: 3500,
      is_active: true,
    });
  });

  test('tenant workspace shows open tasks of the tenant property', async ({ page }) => {
    await admin.from('tasks').insert([
      { user_id: broker.id, title: `תיקון דוד ${tag}`, status: 'open', priority: 'high', property_id: propertyId },
      { user_id: broker.id, title: `משימה שבוצעה ${tag}`, status: 'done', priority: 'low', property_id: propertyId },
    ]);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.getByText(tenantName).locator('visible=true').first().click();
    const card = page.getByRole('dialog', { name: 'פרטי שוכר' });
    await card.getByRole('button', { name: 'משימות', exact: true }).click();
    await expect(card.getByText(`תיקון דוד ${tag}`)).toBeVisible();
    await expect(card.getByText(`משימה שבוצעה ${tag}`)).toHaveCount(0);
    await admin.from('tasks').delete().eq('property_id', propertyId);
  });

  test.afterAll(async () => {
    await admin.from('leases').delete().eq('property_id', propertyId);
    await admin.from('property_units').delete().eq('property_id', propertyId);
    await admin.from('tenants').delete().eq('id', tenantId);
    await admin.from('properties').delete().eq('id', propertyId);
  });

  test('broker selects fields, previews and creates an expiring link', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.getByText(tenantName).locator('visible=true').first().click();
    await page.getByRole('button', { name: 'שיתוף / PDF' }).click();
    const dialog = page.getByRole('dialog', { name: 'שיתוף כרטיס שוכר' });
    await dialog.getByLabel('פרטי קשר').uncheck();
    const preview = dialog.getByTestId('tenant-card-snapshot');
    await expect(preview).toContainText(tenantName);
    await expect(preview).not.toContainText('0502222222');
    await dialog.locator('select[name="share-expiry"]').selectOption('3');
    await dialog.getByRole('button', { name: 'יצירת קישור מאובטח' }).click();
    const url = dialog.getByTestId('tenant-share-url');
    await expect(url).toContainText('/share/tenant/');
    shareUrl = (await url.textContent())!.trim();
    await expect(dialog.getByTestId('tenant-share-history')).toContainText('פעיל');
    await page.screenshot({ path: 'test-results/localdb/wave3-share-modal.png' });

    const { data: rows } = await admin.from('tenant_card_shares').select('sections, expires_at, token_hash').eq('tenant_id', tenantId);
    expect(rows).toHaveLength(1);
    expect(rows![0].sections.sort()).toEqual(['profile', 'units']);
    expect(rows![0].token_hash).not.toBe(shareUrl.split('/').pop());
    const days = (new Date(rows![0].expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.9);
    expect(days).toBeLessThan(3.1);
  });

  test('anonymous visitor sees only selected fields, then revoke kills the link', async ({ browser, page }) => {
    const anonCtx = await browser.newContext({ locale: 'he-IL' });
    const anonPage = await anonCtx.newPage();
    await anonPage.goto(shareUrl);
    const card = anonPage.getByTestId('tenant-card-snapshot');
    await expect(card).toContainText(tenantName, { timeout: 15_000 });
    await expect(card).toContainText(`S${tag}`);
    await expect(card).not.toContainText('0502222222');
    await expect(card).not.toContainText('000000026');
    await expect(card).not.toContainText(`הערה פנימית ${tag}`);
    await anonPage.screenshot({ path: 'test-results/localdb/wave3-shared-card.png' });

    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.getByText(tenantName).locator('visible=true').first().click();
    await page.getByRole('button', { name: 'שיתוף / PDF' }).click();
    const history = page.getByRole('dialog', { name: 'שיתוף כרטיס שוכר' }).getByTestId('tenant-share-history');
    await expect(history).toContainText('צפיות 1/50');
    await history.getByRole('button', { name: 'ביטול קישור' }).click();
    await expect(history).toContainText('בוטל');

    await anonPage.reload();
    await expect(anonPage.getByTestId('shared-tenant-error')).toContainText('הקישור אינו זמין');
    const { data: events } = await admin
      .from('tenant_card_share_events')
      .select('event, tenant_card_shares!inner(tenant_id)')
      .eq('tenant_card_shares.tenant_id', tenantId);
    expect((events ?? []).map((e) => e.event).sort()).toEqual(['created', 'revoked', 'viewed']);
    await anonCtx.close();
  });
});
