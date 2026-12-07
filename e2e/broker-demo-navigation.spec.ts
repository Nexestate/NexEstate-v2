import { test, expect } from '@playwright/test';

const DEMO_PROFILE = {
  id: 'demo-user-qa',
  email: 'qa@nexestate.local',
  full_name: 'QA Broker',
  role: 'broker' as const,
};

async function seedDemoSession(page: import('@playwright/test').Page) {
  await page.goto('/login');
  const dismiss = page.getByRole('button', { name: 'הבנתי' });
  if (await dismiss.isVisible().catch(() => false)) await dismiss.click();
  await expect(page.getByText('מצב Demo')).toBeVisible({ timeout: 15_000 });
  await page.evaluate((profile) => {
    localStorage.setItem('nexestate-demo-user', JSON.stringify(profile));
  }, DEMO_PROFILE);
  await page.goto('/broker');
  await expect(page).toHaveURL(/\/broker/);
}

test.describe('Broker demo navigation (local QA)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('global nav pages load with workspace titles', async ({ page }) => {
    await page.goto('/broker/properties');
    await expect(page.getByRole('heading', { name: 'נכסים מנוהלים' })).toBeVisible();

    await page.goto('/broker/units');
    await expect(page.getByRole('heading', { name: 'ניהול יחידות' })).toBeVisible();

    await page.goto('/broker/tenants');
    await expect(page.getByRole('heading', { name: 'ניהול שוכרים' })).toBeVisible();

    await page.goto('/broker/leases');
    await expect(page.getByRole('heading', { name: 'ניהול חוזים' })).toBeVisible();

    await page.goto('/broker/payments');
    await expect(page.getByRole('heading', { name: 'תשלומים' })).toBeVisible();

    await page.goto('/broker/marketing-listings');
    await expect(page.getByRole('heading', { name: 'נכסים לשיווק' })).toBeVisible();
  });

  test('theme toggle switches document class', async ({ page }) => {
    await page.goto('/broker');
    const toggle = page.getByRole('button', { name: /עבור למצב/ });
    await expect(toggle).toBeVisible();
    const html = page.locator('html');
    const before = await html.evaluate((el) => el.classList.contains('dark'));
    await toggle.click();
    await expect
      .poll(async () => html.evaluate((el) => el.classList.contains('dark')))
      .not.toBe(before);
  });

  test('broker home visual baseline', async ({ page }, testInfo) => {
    await page.goto('/broker');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('broker-home.png'),
      fullPage: true,
    });
  });

  test('property workspace uses single subnav', async ({ page }) => {
    await page.goto('/broker/properties');
    const propertyLink = page.locator('aside a[href*="/broker/properties/"]').first();
    const href = await propertyLink.getAttribute('href');
    test.skip(!href, 'No demo properties in sidebar');
    await propertyLink.click();
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' })).toBeVisible();
    const propertyNav = page.getByRole('navigation', { name: 'ניווט נכס' });
    await propertyNav.getByRole('link', { name: 'יחידות', exact: true }).click();
    await expect(page).toHaveURL(/tab=units/);
    await propertyNav.getByRole('link', { name: 'חוזים', exact: true }).click();
    await expect(page).toHaveURL(/tab=leases/);
    await propertyNav.getByRole('link', { name: 'תשלומים', exact: true }).click();
    await expect(page).toHaveURL(/tab=payments/);
    await propertyNav.getByRole('link', { name: 'מסמכים', exact: true }).click();
    await expect(page).toHaveURL(/tab=documents/);
  });

  test('sidebar does not show removed global CRM property modules', async ({ page }) => {
    await page.goto('/broker');
    const aside = page.locator('aside');
    await expect(aside.getByRole('link', { name: 'נכסים מנוהלים' })).toBeVisible();
    await expect(aside.getByRole('link', { name: 'נכסים לשיווק' })).toBeVisible();
    await expect(aside.getByRole('link', { name: 'שוכרים' })).toHaveCount(0);
    await expect(aside.getByRole('link', { name: 'יחידות' })).toHaveCount(0);
  });
});