import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test.describe('Brokerage agreement wizard', () => {
  test.beforeEach(async ({ page }) => {
    const broker = await createUser('broker', `agr-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
  });

  test('opens agreement wizard from agreements page', async ({ page }) => {
    await page.getByRole('button', { name: /קישור חדש|הסכם/ }).first().click();
    await expect(page.getByText('סוג עסקה').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('שלב 1').first()).toBeVisible();
  });
});
