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

  test('mobile drawer fully hidden when closed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/broker');
    const drawerLogout = page
      .locator('.fixed.inset-y-0.start-0.lg\\:hidden')
      .getByRole('button', { name: 'אפשרויות משתמש ותפריט' });
    await expect(drawerLogout).not.toBeInViewport();
    await page.getByRole('button', { name: 'תפריט' }).click();
    await expect(drawerLogout).toBeInViewport();
    // The open drawer covers the overlay centre (RTL: drawer on the right) — click the exposed edge.
    await page.locator('button.overlay-blur').click({ position: { x: 20, y: 400 } });
    await expect(drawerLogout).not.toBeInViewport();
    await assertNoHorizontalOverflow(page);
  });
});