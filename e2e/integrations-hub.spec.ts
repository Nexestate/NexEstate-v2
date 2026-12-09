import { test, expect } from '@playwright/test';
import { assertNoHorizontalOverflow, seedDemoSession } from './helpers';

test.describe('Settings — integrations hub', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('no API key entry in browser and no provider shown as connected', async ({ page }) => {
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'גבייה וחשבוניות' }).first().click();
    const hub = page.getByTestId('integrations-hub');
    await expect(hub).toBeVisible();
    for (const slug of ['morning', 'icount', 'sumit', 'grow', 'cardcom', 'payplus', 'tranzila']) {
      await expect(hub.locator(`[data-provider="${slug}"]`)).toContainText('בקרוב');
    }
    await expect(page.getByLabel('מפתח API')).toHaveCount(0);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(hub.getByText(/מחובר|^זמין$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'שמור פרטי גבייה' })).toBeVisible();
    await page.screenshot({ path: 'test-results/wave5-integrations-hub.png', fullPage: true });
  });

  test('hub fits mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'גבייה וחשבוניות' }).first().click();
    await expect(page.getByTestId('integrations-hub')).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
