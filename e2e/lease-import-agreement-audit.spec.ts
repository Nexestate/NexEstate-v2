import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import { DEMO_QA_USER_ID, readQueueReadyItem } from './helpers/leaseImportDraft';

test.describe('Lease import agreement audit (synthetic, no upload)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
  });

  test('loads self-audit panel on step 3 for seeded draft', async ({ page }) => {
    await page.evaluate((uid) => {
      localStorage.setItem(
        `nexestate-ai-lease-queue-meta:${uid}`,
        JSON.stringify([
          {
            id: 'audit-draft',
            uploadFileName: 'synthetic-audit.pdf',
            status: 'ready',
            wizardStep: 3,
            documentText:
              '--- עמוד 1 ---\nעל אף האמור דמי השכירות 2000 ש"ח.\nשטח נטו 90. שטח ברוטו 100.\n',
            extraction: {
              synthetic: true,
              tenant_hint: { display_name: 'Test Co', company_number: '514123456' },
              fields: {
                monthly_rent: { value: 2000, source_page: 1, confidence: 0.9 },
                rent_per_sqm: { value: 25, source_page: 1, confidence: 0.9 },
                gross_area_sqm: { value: 100, source_page: 1, confidence: 0.9 },
                net_area_sqm: { value: 90, source_page: 1, confidence: 0.9 },
                start_date: { value: '2027-02-01', source_page: 1, confidence: 0.9 },
              },
            },
          },
        ]),
      );
    }, DEMO_QA_USER_ID);
    await page.reload();
    await page.getByRole('button', { name: 'המשך טיפול' }).click();
    await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await expect(page.getByTestId('lease-import-self-audit')).toBeVisible();
    await expect(page.getByText('ביקורת עצמית')).toBeVisible();
  });
});