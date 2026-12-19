import { test, expect } from '@playwright/test';
import { assertNoHorizontalOverflow, seedDemoSession } from './helpers';

test.describe('KPI drill-down and filter persistence', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('leads active filter matches table rows', async ({ page }) => {
    await page.goto('/broker/leads?leadStatus=active');
    const kpi = page.getByRole('button', { name: /^לידים פעילים:/ });
    await expect(kpi).toBeVisible();
    const aria = (await kpi.getAttribute('aria-label')) ?? '';
    const expected = Number(aria.split(':').pop()?.trim());
    const rows = page.locator('main table tbody tr');
    await expect(rows.first()).toBeVisible();
    await expect(rows).toHaveCount(expected);
  });

  test('units maintenance filter on second managed property', async ({ page }) => {
    await page.goto('/broker/properties/prop-3?tab=units');
    await page.getByRole('button', { name: /בתחזוקה/ }).click();
    await expect(page).toHaveURL(/unitStatus=maintenance/);
    await expect(page.locator('main table tbody tr')).toHaveCount(1);
    await assertNoHorizontalOverflow(page);
  });

  test('browser back clears lease filter', async ({ page }) => {
    await page.goto('/broker/leases');
    await page.getByRole('button', { name: /לחידוש/ }).first().click();
    await expect(page).toHaveURL(/filter=renewal/);
    await page.goBack();
    await expect(page).not.toHaveURL(/filter=renewal/);
  });

  test('reports retain property filter in URL', async ({ page }) => {
    await page.goto('/broker/reports?property=prop-1&period=current_month');
    await expect(page).toHaveURL(/property=prop-1/);
    await expect(page.getByLabel('סינון נכס')).toHaveValue(/בניין שקטר 30|prop-1/);
    await expect(page.getByLabel('סינון תקופה')).toHaveValue('current_month');
  });
});