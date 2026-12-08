import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

const PROPERTY_TABS = ['סקירה', 'יחידות', 'שוכרים', 'חוזים', 'תשלומים', 'מסמכים'] as const;

test.describe('Property-centric QA', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('legacy my-properties redirects to marketing-listings', async ({ page }) => {
    await page.goto('/broker/my-properties');
    await expect(page).toHaveURL(/\/broker\/marketing-listings/);
  });

  test('marketing lists only explicit publish intent', async ({ page }) => {
    await page.goto('/broker/marketing-listings');
    await expect(page.getByRole('heading', { name: /רמת גן/ })).toBeVisible();
    await expect(page.getByText('בניין שקטר')).toHaveCount(0);
  });

  test('portfolio banner on global units', async ({ page }) => {
    await page.goto('/broker/units');
    await expect(page.getByText('תצוגת יחידות מרוכזת')).toBeVisible();
  });

  test('property primary tabs navigate in context', async ({ page }) => {
    await page.goto('/broker/properties');
    const link = page.locator('a[href*="/broker/properties/"]').first();
    await link.click();
    const nav = page.getByRole('navigation', { name: 'ניווט נכס' });
  for (const label of PROPERTY_TABS) {
      await nav.getByRole('link', { name: label, exact: true }).click();
      await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
  });

  test('theme toggle on portfolio page', async ({ page }) => {
    await page.goto('/broker/properties');
    const html = page.locator('html');
    const toggle = page.getByRole('button', { name: /עבור למצב/ });
    const before = await html.evaluate((el) => el.classList.contains('dark'));
    await toggle.click();
    await expect
      .poll(async () => html.evaluate((el) => el.classList.contains('dark')))
      .not.toBe(before);
  });

  test('screenshots — key screens', async ({ page }, testInfo) => {
    const shots: Array<{ path: string; url: string }> = [
      { path: 'qa-broker-home.png', url: '/broker' },
      { path: 'qa-properties.png', url: '/broker/properties' },
      { path: 'qa-marketing.png', url: '/broker/marketing-listings' },
    ];
    for (const { path, url } of shots) {
      await page.goto(url);
      await page.waitForTimeout(300);
      await page.screenshot({ path: testInfo.outputPath(path), fullPage: true });
    }
    const propLink = page.locator('a[href*="/broker/properties/"]').first();
    if (await propLink.isVisible()) {
      await propLink.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: testInfo.outputPath('qa-property-workspace.png'), fullPage: true });
    }
  });
});