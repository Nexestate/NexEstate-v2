import { expect, test } from '@playwright/test';

async function demoLoginViaNext(page: import('@playwright/test').Page, email: string, nextPath: string) {
  const next = encodeURIComponent(nextPath.startsWith('/') ? nextPath : `/${nextPath}`);
  await page.goto(`/login?next=${next}`);
  await expect(page.getByText(/מצב הדגמה|מצב Demo/)).toBeVisible();
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.locator('input[type="password"]').fill('demo-pass');
  await page.getByRole('button', { name: 'התחבר' }).click();
  await expect(page).toHaveURL(new RegExp(nextPath.split('?')[0].replace(/\//g, '\\/')), { timeout: 15_000 });
}

test.describe('public support routing (demo)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByText(/מצב הדגמה|מצב Demo/)).toBeVisible();
  });

  test('anonymous support entry uses contact or login with next', async ({ page }) => {
    await page.goto('/contact?intent=support');
    await expect(page.getByText(/תמיכה טכנית ללקוחות מחוברים/)).toBeVisible();
    await page.goto('/login?next=%2Fbroker%2Fsettings%3Ftab%3Dsupport');
    await expect(page).toHaveURL(/next=%2Fbroker%2Fsettings/);
  });

  test('broker lands on support panel in settings', async ({ page }) => {
    await demoLoginViaNext(page, 'broker@demo.test', '/broker/settings?tab=support');
    await expect(page.getByText(/תמיכה אסינכרונית/)).toBeVisible();
    await expect(page.getByText('פרטיות ותמיכה')).toBeVisible();
  });

  test('buyer lands on support panel in settings', async ({ page }) => {
    await demoLoginViaNext(page, 'buyer@demo.test', '/buyer/settings?tab=support');
    await expect(page.getByText(/תמיכה אסינכרונית/)).toBeVisible();
  });

  test('admin lands on support inbox', async ({ page }) => {
    await demoLoginViaNext(page, 'admin@demo.test', '/admin/support');
    await expect(page.getByRole('heading', { name: /פניות ותמיכה|פניות תמיכה/ })).toBeVisible();
  });

  test('login preserves next to broker support', async ({ page }) => {
    await demoLoginViaNext(page, 'owner@demo.test', '/broker/settings?tab=support');
    await expect(page.getByText(/תמיכה אסינכרונית/)).toBeVisible();
  });

  test('property owner uses broker support settings', async ({ page }) => {
    await demoLoginViaNext(page, 'owner@demo.test', '/broker/settings?tab=support');
    await expect(page.getByText(/תמיכה אסינכרונית/)).toBeVisible();
  });

  test('property manager uses broker support settings', async ({ page }) => {
    await demoLoginViaNext(page, 'manager@demo.test', '/broker/settings?tab=support');
    await expect(page.getByText(/תמיכה אסינכרונית/)).toBeVisible();
  });
});