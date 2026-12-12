import { expect, test } from '@playwright/test';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

async function insertManagedProperty(admin: ReturnType<typeof serviceClient>, brokerId: string, title: string) {
  const { data, error } = await admin
    .from('properties')
    .insert({
      title,
      address: 'רחוב בדיקה 1',
      city: 'תל אביב',
      broker_id: brokerId,
      owner_id: brokerId,
      created_by: brokerId,
      price: 1,
      visibility: 'private',
      featured: false,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

test.describe('broker portfolio overview & KPI drill-down', () => {
  test('empty portfolio shows empty state; KPI opens list not create modal', async ({ page }) => {
    const broker = await createUser('broker', `pf-empty-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker');
    await expect(page.getByText('אין נכסים מנוהלים בתיק')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('link', { name: /נכסים מנוהלים/ }).first().click();
    await expect(page).toHaveURL(/\/broker\/properties/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('single managed property shows name; tenant KPI navigates filtered list', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const broker = await createUser('broker', `pf-one-${tag}`);
    const title = `בניין שקטל ${tag}`;
    await insertManagedProperty(admin, broker.id, title);

    await loginViaUi(page, broker.email);
    await page.goto('/broker');
    await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('נכס מנוהל אחד')).toBeVisible();
    await page.getByRole('link', { name: /שוכרים עם חוזה פעיל/ }).click();
    await expect(page).toHaveURL(/\/broker\/tenants/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('workspace links are a compact strip at 1440px, not a tall card', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `pf-strip-${tag}`);
    await insertManagedProperty(serviceClient(), broker.id, `בניין רצועה ${tag}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginViaUi(page, broker.email);
    await page.goto('/broker');
    const strip = page.getByText('מרכזי עבודה:').locator('..');
    await expect(strip).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: evidencePath('audit', process.env.AUDIT_PHASE ?? 'after', 'dashboard', 'workspace-strip-1440.png'), fullPage: true });
    const box = await strip.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(48);
    await strip.getByRole('link', { name: 'דוחות וניתוחים' }).click();
    await expect(page).toHaveURL(/\/broker\/reports/);
  });

  test('multi-property filter updates headline and preserves KPI navigation', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const broker = await createUser('broker', `pf-multi-${tag}`);
    const a = `אלפא ${tag}`;
    const b = `בטא ${tag}`;
    await insertManagedProperty(admin, broker.id, a);
    await insertManagedProperty(admin, broker.id, b);

    await loginViaUi(page, broker.email);
    await page.goto('/broker');
    await expect(page.getByText('2 נכסים מנוהלים')).toBeVisible({ timeout: 30_000 });
    await page.getByLabel('סינון נכס בתיק').selectOption({ label: a });
    await expect(page).toHaveURL(/\?property=/);
    await expect(page.getByRole('heading', { level: 2, name: a })).toBeVisible();
    await page.getByLabel('סינון נכס בתיק').selectOption({ label: 'כל הנכסים' });
    await expect(page.getByText('2 נכסים מנוהלים')).toBeVisible();
    await page.getByRole('link', { name: /חוזים פעילים/ }).click();
    await expect(page).toHaveURL(/\/broker\/leases/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});