import { test, expect } from '@playwright/test';

/**
 * Brokerage wizard smoke (local/demo). Full finalize requires Supabase local schema.
 */
test.describe('Brokerage agreement wizard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(() => {
      localStorage.setItem(
        'nexestate.demoSession',
        JSON.stringify({
          user: {
            id: 'demo-broker',
            email: 'demo@nexestate.local',
            full_name: 'מתווך דמו',
            role: 'broker',
          },
        }),
      );
    });
    await page.goto('/broker/agreements');
  });

  test('opens agreement wizard from agreements page', async ({ page }) => {
    await page.getByRole('button', { name: /קישור חדש|הסכם/ }).first().click();
    await expect(page.getByText('סוג עסקה').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('שלב 1').first()).toBeVisible();
  });
});