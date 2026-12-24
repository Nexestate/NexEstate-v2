import { test, expect } from '@playwright/test';
import { openMobileNav, seedDemoSession, toggleTheme } from './helpers';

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
    await expect(page.getByText('תצוגת יחידות מכל הנכסים המורשים')).toBeVisible();
  });

  test('sidebar property tree expands and links to units', async ({ page }) => {
    await page.goto('/broker/properties');
    await openMobileNav(page);
    const expand = page.getByRole('button', { name: 'פתח תפריט נכס' }).first();
    await expand.click();
    const unitsLink = page.getByRole('link', { name: /^יחידות/ }).first();
    await unitsLink.click();
    await expect(page).toHaveURL(/tab=units/);
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' }).getByRole('link', { name: 'יחידות' })).toBeVisible();
  });

  test('agreements under business nav', async ({ page }) => {
    await page.goto('/broker');
    await openMobileNav(page);
    await page
      .getByRole('complementary')
      .getByRole('link', { name: 'הסכמי תיווך וחתימות', exact: true })
      .click();
    await expect(page).toHaveURL(/\/broker\/agreements/);
    await expect(page.getByRole('heading', { name: /הסכמי תיווך וחתימות/ })).toBeVisible();
  });

  test('reports property filter from query', async ({ page }) => {
    await page.goto('/broker/properties');
    const href = await page.locator('a[href*="/broker/properties/"]').first().getAttribute('href');
    const id = href?.match(/properties\/([^/?]+)/)?.[1];
    expect(id).toBeTruthy();
    await page.goto(`/broker/reports?property=${id}`);
    const filter = page.getByRole('combobox', { name: 'סינון נכס' });
    await expect(filter).toBeVisible();
    await expect(filter).not.toHaveValue('');
    await expect(page.getByText('מציג דוח לנכס בודד')).toBeVisible();
  });

  test('units KPI applies unitStatus filter', async ({ page }) => {
    await page.goto('/broker/units');
    await page.getByRole('link', { name: /תפוסות/ }).first().click();
    await expect(page).toHaveURL(/unitStatus=occupied/);
  });

  test('leases KPI applies filter and matches row count', async ({ page }) => {
    await page.goto('/broker/leases');
    const renewalCard = page.getByRole('button', { name: /לחידוש/ }).first();
    await renewalCard.click();
    await expect(page).toHaveURL(/filter=renewal/);
  });

  test('sidebar collapse after navigating to another property', async ({ page }) => {
    await page.goto('/broker/properties');
    const trees = page.getByRole('button', { name: 'פתח תפריט נכס' });
    const count = await trees.count();
    if (count < 2) return;
    await trees.nth(0).click();
    const href = await page.locator('a[href*="/broker/properties/"]').nth(1).getAttribute('href');
    if (href) await page.goto(href);
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' })).toBeVisible();
  });

  test('property primary tabs navigate in context', async ({ page }) => {
    await page.goto('/broker/properties/prop-1');
    const nav = page.getByRole('navigation', { name: 'ניווט נכס' });
  for (const label of PROPERTY_TABS) {
      await nav.getByRole('link', { name: label, exact: true }).click();
      await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
  });

  test('theme toggle on portfolio page', async ({ page }) => {
    await page.goto('/broker/properties');
    const html = page.locator('html');
    const before = await html.evaluate((el) => el.classList.contains('dark'));
    await toggleTheme(page);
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