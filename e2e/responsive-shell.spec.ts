import { test, expect } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  expectManagedPropertyCount,
  seedDemoSession,
  toggleTheme,
} from './helpers';

test.describe('Responsive shell', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('broker home RTL and theme', async ({ page }) => {
    await page.goto('/broker');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const html = page.locator('html');
    const before = await html.evaluate((el) => el.classList.contains('dark'));
    await toggleTheme(page);
    await expect
      .poll(async () => html.evaluate((el) => el.classList.contains('dark')))
      .not.toBe(before);
    await assertNoHorizontalOverflow(page);
  });

  test('property subnav on narrow viewport', async ({ page }) => {
    await page.goto('/broker/properties/prop-1?tab=units');
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('multi-property sidebar trees', async ({ page }) => {
    await expectManagedPropertyCount(page, 2);
  });
});