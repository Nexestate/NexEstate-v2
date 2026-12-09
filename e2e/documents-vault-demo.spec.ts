import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('Documents vault (demo UI)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('vault page loads with stat cards and filter', async ({ page }, testInfo) => {
    await page.goto('/broker/documents');
    await expect(page.getByRole('heading', { name: 'כספת מסמכים' })).toBeVisible();
    await expect(page.getByText('מעקב מסמכים נדרשים לפי שוכר')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('documents-vault.png'), fullPage: true });
  });
});