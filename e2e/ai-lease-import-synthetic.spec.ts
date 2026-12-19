import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('AI lease import (synthetic DEV)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('broker can process synthetic fixture through mock OCR queue', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/broker/lease-import');
    await expect(page.getByRole('heading', { name: 'ייבוא חוזה' })).toBeVisible();
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();

    await page.locator('input[type=file]').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });

    await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('סיכום איכות קריאה')).toBeVisible();

    await page.getByRole('button', { name: 'העלאת מסמך חדש' }).click();
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();
    await expect(page.getByRole('button', { name: /1\.\s*העלאת מסמך/ })).toBeVisible();
    await expect(page.getByText('טיוטות קודמות')).toBeVisible();
    await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible();
  });
});
