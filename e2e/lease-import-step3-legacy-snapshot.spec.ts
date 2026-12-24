import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import { leaseImportAdvanceToReviewStep, leaseImportOpenAllContractDetails } from './helpers/leaseImportFlow';

test.describe('Lease import step 3 field review', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('opened contract details show editable review fields @ 1920x1080', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await leaseImportAdvanceToReviewStep(page);
    await leaseImportOpenAllContractDetails(page);
    const pane = page.locator('[data-testid="lease-import-data-pane"], [data-testid="lease-import-data-pane-mobile"]').filter({ visible: true }).first();
    await pane.getByRole('button', { name: 'הצגת כל פרטי החוזה' }).click();
    await pane.getByRole('button', { name: 'פתיחת הכל' }).click();

    const rent = pane.locator('[data-testid="lease-import-inline-field"][data-field-label="דמי שכירות חודשיים"]');
    const start = pane.locator('[data-testid="lease-import-inline-field"][data-field-label="תחילת שכירות"]');
    await expect(rent).toBeVisible();
    await expect(start).toBeVisible();
    const editableFields = pane.getByTestId('lease-import-inline-field');
    expect(await editableFields.count()).toBeGreaterThan(5);
    await expect(page.getByRole('button', { name: 'המשך לאישור' })).toBeVisible();
  });
});