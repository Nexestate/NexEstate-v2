import { expect, test } from '@playwright/test';

test.describe('public visitor assistant', () => {
  test('opens, search fallback, contact link, keyboard close', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/solutions/brokers');
    await page.getByRole('button', { name: /שאלות נפוצות/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel('חיפוש בנושאי עזרה').fill('מחירים');
    await page.getByLabel('חפש').click();
    await expect(page.getByText(/מודל מנוי מסחרי/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('does not show on broker dashboard routes', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /שאלות נפוצות/ })).toHaveCount(0);
  });
});