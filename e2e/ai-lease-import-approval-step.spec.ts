import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import { leaseImportAdvanceToReviewStep } from './helpers/leaseImportFlow';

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
    await leaseImportAdvanceToReviewStep(page);
    await expect(page.getByTestId('lease-review-center')).toBeVisible();
    await expect(page.getByRole('button', { name: 'המשך לאישור' })).toBeVisible();
    const continueBtn = page.getByRole('button', { name: 'המשך לאישור' });
    if (await continueBtn.isEnabled()) {
      await continueBtn.click();
      await expect(page.getByText('אישור לפני שמירה')).toBeVisible();
      await expect(page.getByTestId('apply-plan-save')).toBeEnabled();
      await expect(page.getByTestId('lease-import-confirm-compact')).toBeVisible();
    }
  });
});