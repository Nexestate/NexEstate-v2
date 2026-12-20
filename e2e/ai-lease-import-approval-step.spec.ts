import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('AI lease import approval summary', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('step 4 shows compact approval summary', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: 'המשך לבדיקת הנתונים' }).click();
    await page.getByRole('button', { name: /4\.\s*אישור ושמירה/ }).click();
    await expect(page.getByText('בדיקה ואישור')).toBeVisible();
    await expect(page.getByText('שיוך רשומות')).toBeVisible();
    await expect(page.getByText('תנאים כספיים ומשפטיים')).toBeVisible();
  });
});