import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('Lease import lifecycle matching', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('occupied units stay selectable and replacement asks for an agreed end date', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });

    const picker = page.getByTestId('lease-import-unit-picker');
    await expect(picker).toBeVisible();
    await picker.getByLabel('חיפוש לפי שם, מספר, קומה או שוכר').fill('12B');
    await expect(picker.getByRole('button', { name: /קומה 12 — משרד B/ })).toBeVisible();
    await picker.getByLabel('חיפוש לפי שם, מספר, קומה או שוכר').fill('');
    await picker.getByRole('button', { name: 'תפוסות' }).click();
    await picker.getByRole('button', { name: /קומה 12 — משרד A/ }).click();
    await expect(page.getByTestId('lease-import-occupied-unit')).toBeVisible();
    await expect(page.getByTestId('lease-import-occupied-unit').getByText('שוכר נוכחי')).toBeVisible();

    await page.getByLabel('סוג הפעולה').selectOption('tenant_replacement');
    await expect(page.getByLabel('מועד סיום מוסכם לשכירות הקודמת')).toBeVisible();
    await expect(page.getByText('אני מאשר את מועד הסיום המוסכם לשכירות הקודמת')).toBeVisible();

    await page.getByLabel('סוג הפעולה').selectOption('enrich_existing');
    await expect(page.getByLabel('מועד סיום מוסכם לשכירות הקודמת')).toHaveCount(0);
  });
});
