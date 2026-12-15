import { expect, test } from '@playwright/test';

test.describe('public visitor assistant', () => {
  test('opens, search fallback, quick inquiry, keyboard close', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/solutions/brokers');
    await page.getByRole('button', { name: 'העוזר הדיגיטלי', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('העוזר הדיגיטלי של NexEstate')).toBeVisible();
    await page.getByLabel('חיפוש בנושאי עזרה').fill('מחירים');
    await page.getByLabel('חפש').click();
    await expect(page.getByRole('dialog').getByText('אין מחירון מנוי סופי', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'חזרה לנושאים' }).click();
    await page.getByRole('button', { name: 'טופס פנייה מהירה' }).click();
    await expect(page.getByRole('dialog').getByLabel(/שם מלא/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('does not show on broker dashboard routes', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'העוזר הדיגיטלי', exact: true })).toHaveCount(0);
  });
});
