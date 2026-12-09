import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('Unit marketing draft UI', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('opens draft from property units table and saves to localStorage', async ({ page }, testInfo) => {
    test.skip(!['desktop', 'desktop-1024', 'tablet-768'].includes(testInfo.project.name), 'wide table');
    await page.goto('/broker/properties/prop-3?tab=units');
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' })).toBeVisible();

    const marketingBtn = page.getByTestId(/unit-marketing-btn-/).first();
    await marketingBtn.scrollIntoViewIfNeeded();
    await expect(marketingBtn).toBeVisible();
    await marketingBtn.click();

    await expect(page.getByRole('heading', { name: 'שיווק היחידה' })).toBeVisible();
    await page.getByLabel('כותרת מודעה').fill('QA יחידה פנויה סינתטית');
    await page.getByRole('button', { name: 'שמור טיוטה' }).click();

    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem('nexestate.unitListingDrafts.v1');
      return raw ? JSON.parse(raw) : {};
    });
    expect(Object.keys(stored).length).toBeGreaterThan(0);
    const first = Object.values(stored)[0] as { title?: string };
    expect(first.title).toContain('QA');
  });

  test('opens draft from marketing card on overview', async ({ page }) => {
    await page.goto('/broker/properties/prop-3?tab=overview');
    const cardBtn = page.getByRole('button', { name: /שיווק היחידה/ }).first();
    await cardBtn.scrollIntoViewIfNeeded();
    await cardBtn.click();
    await expect(page.getByRole('heading', { name: 'שיווק היחידה' })).toBeVisible();
  });

  test('unit detail panel shows marketing button for available unit', async ({ page }) => {
    await page.goto('/broker/properties/prop-3?tab=overview');
    const row = page.locator('table tbody tr').filter({ hasText: 'פנוי' }).first();
    await row.click();
    await expect(page.getByRole('dialog').getByRole('button', { name: /שיווק היחידה|עריכת טיוטה|עריכת מודעה/ })).toBeVisible();
  });
});