import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import {
  DEMO_QA_USER_ID,
  uploadSyntheticLease,
  reloadKeepingStorage,
  readExtractionField,
} from './helpers/leaseImportDraft';

const AGREEMENT_AUDIT_TEXT = `--- עמוד 1 ---
2.1 דמי השכירות
תעריף של 25 ש"ח למ"ר על שטח ברוטו של 100 מ"ר.
על אף האמור, יעמדו דמי השכירות על סך של 2,000 ש"ח לחודש.
1.1 שטח נטו 90 מ"ר. שטח ברוטו 100 מ"ר. שטחים משותפים 15%.
`;

/** Optional local spec (not in playwright-qa.yml). Core logic covered by Vitest. */
test.describe('Lease import agreement audit (synthetic, no upload)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate((uid) => localStorage.removeItem(`nexestate-ai-lease-queue-meta:${uid}`), DEMO_QA_USER_ID);
  });

  test('shows agreement audit panel on step 3 after synthetic upload', async ({ page }) => {
    test.setTimeout(180_000);
    await uploadSyntheticLease(page);
    await page.evaluate(
      ({ uid, text }) => {
        const fields = {
          net_area_sqm: { value: 90, source_page: 1, confidence: 0.9 },
          gross_area_sqm: { value: 100, source_page: 1, confidence: 0.9 },
          shared_area_percent: { value: 15, source_page: 1, confidence: 0.85 },
          shared_area_sqm: { value: 13.5, source_page: 1, confidence: 0.85, value_kind: 'inferred' },
          rent_per_sqm: { value: 25, source_page: 1, confidence: 0.9 },
          monthly_rent: { value: 2000, source_page: 1, confidence: 0.95 },
          annual_rent: { value: 24000, source_page: 1, confidence: 0.9 },
          include_vat: { value: false, source_page: 1, confidence: 0.8 },
          vat_display: { value: 'בתוספת מע״מ', source_page: 1, confidence: 0.8 },
          start_date: { value: '2027-02-01', source_page: 1, confidence: 0.95 },
          end_date: { value: '2028-01-31', source_page: 1, confidence: 0.95 },
        };
        const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
        if (!raw) return;
        const items = JSON.parse(raw) as Array<Record<string, unknown>>;
        const item = items.find((i) => i.status === 'ready') ?? items[0];
        if (!item) return;
        item.documentText = text;
        item.wizardStep = 3;
        item.reviewReached = true;
        item.pipelineUpgradeVersion = 16;
        const extraction = (item.extraction ?? {}) as Record<string, unknown>;
        extraction.fields = fields;
        extraction.synthetic = true;
        extraction.document_meta = { ...(extraction.document_meta as object), extraction_pipeline_version: 16 };
        item.extraction = extraction;
        localStorage.setItem(`nexestate-ai-lease-queue-meta:${uid}`, JSON.stringify(items));
      },
      { uid: DEMO_QA_USER_ID, text: AGREEMENT_AUDIT_TEXT },
    );
    await reloadKeepingStorage(page);
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(2000);
    await expect(page.getByTestId('lease-import-self-audit')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/אינדקס סעיפים בעברית/)).toBeVisible();
  });
});