import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('AI lease import (synthetic DEV)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('broker can process synthetic fixture through mock OCR queue', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/broker/lease-import');
    await expect(page.getByRole('heading', { name: 'העלאת מסמכים (סינתטי)' })).toBeVisible();

    await page.getByRole('button', { name: 'טען את שלושת הפיילוט' }).click();
    await expect(page.getByText('בתור').first()).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: 'הפעלת תור עיבוד' })).toBeEnabled({ timeout: 5000 });
    await page.getByRole('button', { name: 'הפעלת תור עיבוד' }).click();

    await expect(page.getByText('מוכן לבדיקה').first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('סינתטי').first()).toBeVisible();
  });
});