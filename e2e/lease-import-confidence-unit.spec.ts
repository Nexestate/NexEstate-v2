import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import { reloadKeepingStorage } from './helpers/leaseImportDraft';
import { DEMO_QA_USER_ID } from './helpers/leaseImportDraft';

const REALISTIC_SECTION_TEXT = `--- עמוד 1 ---
הסכם שנערך בשנת 2026
--- עמוד 2 ---
סעיף 3.1 תחילת השכירות
תקופת השכירות תחל ביום 01.02.2027 ותסתיים ביום 31.01.2029 לתקופה של 2 שנים.
דמי השכירות 2,000 ₪ לחודש.
`;

test.describe('Lease import — document verification and unit picker', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate((uid) => localStorage.removeItem(`nexestate-ai-lease-queue-meta:${uid}`), DEMO_QA_USER_ID);
  });

  test('step 3: anchored start date needs no manual confirm; unit picker in review center', async ({ page }) => {
    test.setTimeout(120_000);
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible({ timeout: 60_000 });
    await page.waitForFunction(
      (uid) => {
        const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
        if (!raw) return false;
        const items = JSON.parse(raw) as Array<{ status?: string }>;
        return items.some((i) => i.status === 'ready');
      },
      DEMO_QA_USER_ID,
      { timeout: 60_000 },
    );
    await page.evaluate(
      ({ uid, text }) => {
        const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
        if (!raw) return;
        const items = JSON.parse(raw) as Array<Record<string, unknown>>;
        const item = items.find((i) => i.status === 'ready') ?? items[0];
        if (!item) return;
        item.documentText = text;
        item.wizardStep = 2;
        item.reviewReached = true;
        const extraction = (item.extraction ?? {}) as Record<string, unknown>;
        const fields = (extraction.fields ?? {}) as Record<string, unknown>;
        fields.start_date = {
          value: '2027-02-01',
          source_page: 2,
          confidence: 0.58,
          source_snippet: 'סעיף 3.1 תחילת השכירות תחל ביום 01.02.2027',
          source_clause: '3.1',
        };
        fields.end_date = {
          value: '2029-01-31',
          source_page: 2,
          confidence: 0.62,
          source_snippet: 'ותסתיים ביום 31.01.2029',
        };
        fields.monthly_rent = { value: 2000, currency: 'ILS', source_page: 2, confidence: 0.95 };
        delete fields.unit_number;
        extraction.fields = fields;
        item.extraction = extraction;
        const match = (item.match ?? {}) as Record<string, unknown>;
        const refs = (match.refs ?? {}) as Record<string, unknown>;
        if (!refs.property_id) refs.property_id = 'prop-demo-tlv';
        refs.unit_id = null;
        refs.unit_label = null;
        match.refs = refs;
        item.match = match;
        item.matchOverrides = { property_id: refs.property_id, unit_id: null, create_unit: false };
        localStorage.setItem(`nexestate-ai-lease-queue-meta:${uid}`, JSON.stringify(items));
      },
      { uid: DEMO_QA_USER_ID, text: REALISTIC_SECTION_TEXT },
    );
    await reloadKeepingStorage(page);
    await expect(page.getByTestId('lease-review-center')).toBeVisible();
    await expect(page.getByText('הזיהוי לא ודאי').filter({ hasText: /תחילת/ })).toHaveCount(0);
    const unitPickerInline = page.getByTestId('review-unit-picker-inline');
    await expect(unitPickerInline).toBeVisible({ timeout: 15_000 });
    await expect(unitPickerInline.getByTestId('lease-import-unit-picker')).toBeVisible();
    await expect(unitPickerInline.getByTestId('lease-import-unit-list')).toBeVisible();
  });
});