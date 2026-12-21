import { test, expect } from '@playwright/test';
import { assertNoHorizontalOverflow, seedDemoSession } from './helpers';

const MOBILE_WIDTHS = [320, 360, 390, 430] as const;

test.describe('PR #47 release gate', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  for (const width of MOBILE_WIDTHS) {
    test(`mobile drawer closed at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/broker');
      const sidebarLogout = page
        .locator('.fixed.inset-y-0.start-0.lg\\:hidden')
        .getByRole('button', { name: 'אפשרויות משתמש ותפריט' });
      await expect(sidebarLogout).not.toBeInViewport();
      await assertNoHorizontalOverflow(page);
    });
  }

  test('tablet 768 — no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/broker/properties/prop-1?tab=overview');
    await assertNoHorizontalOverflow(page);
  });

  test('VAT toggle hidden on settings, visible on financial home', async ({ page }) => {
    await page.goto('/broker/settings');
    await expect(page.getByLabel('כולל מע״מ')).toHaveCount(0);
    await page.goto('/broker');
    await expect(page.getByLabel('כולל מע״מ')).toBeVisible();
  });

  test('long property title wraps in header', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/broker/properties/prop-1?tab=leases');
    const heading = page.locator('header h1').first();
    await expect(heading).toBeVisible();
    const box = await heading.boundingBox();
    expect(box).toBeTruthy();
    if (box) {
      expect(box.height).toBeGreaterThan(18);
    }
  });
});