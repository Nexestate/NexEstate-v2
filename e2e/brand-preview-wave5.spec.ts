import { expect, test } from '@playwright/test';

const KIT_LABELS: Record<string, RegExp> = {
  n1: /אות N גאומטרית/,
  n2: /וורדמארק טיפוגרפי/,
  n3: /קשת אדריכלית/,
  n4: /מונוגרם NE/,
  n5: /מודולרי/,
  n6: /אורביט/,
};

test.describe('Brand preview wave 2026', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-preview');
    await expect(page.getByRole('heading', { name: /כיווני מיתוג חדשים/ })).toBeVisible();
  });

  for (const [id, pattern] of Object.entries(KIT_LABELS)) {
    test(`kit ${id} renders assets and login mock`, async ({ page }) => {
      await page.getByRole('button', { name: pattern }).click();
      await expect(page.getByRole('button', { name: 'כניסה' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: 'לוח בקרה' })).toBeVisible();
    });
  }

  test('light and dark toggle', async ({ page }) => {
    await page.getByRole('button', { name: 'כהה' }).click();
    await page.getByRole('button', { name: 'בהיר' }).click();
    await expect(page.getByText('Preview בלבד')).toBeVisible();
  });
});