import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { DEMO_PROFILE, seedDemoSession } from './helpers';

const LOCAL_PDF = process.env.LOCAL_COMMERCIAL_PDF?.trim();
const REPORT_OUT =
  process.env.LEASE_EXTRACT_REPORT_OUT?.trim() ??
  'C:\\Users\\User\\AppData\\Local\\Temp\\nexestate-lease-extract-report.json';
const TEXT_DUMP = process.env.LEASE_EXTRACT_DUMP_TEXT?.trim();

test.describe('Local commercial scan (owner machine only)', () => {
  test.skip(!LOCAL_PDF, 'Set LOCAL_COMMERCIAL_PDF to an absolute path on this machine');

  test('extract commercial scanned lease in browser OCR pipeline', async ({ page }) => {
    test.setTimeout(15 * 60_000);
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();

    await page.locator('input[type="file"]').first().setInputFiles(LOCAL_PDF!);

    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({
      timeout: 14 * 60_000,
    });

    const payload = await page.evaluate((profileId) => {
      const key = `nexestate-ai-lease-queue-meta:${profileId}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const items = JSON.parse(raw) as Array<Record<string, unknown>>;
      const ready = items.find((row) => row.status === 'ready') ?? items[items.length - 1];
      if (!ready) return null;
      const extraction = ready.extraction as Record<string, unknown> | undefined;
      const fields = extraction?.fields as Record<string, { value?: unknown }> | undefined;
      const pick = (v: unknown) =>
        v && typeof v === 'object' && v !== null && 'value' in v ? (v as { value: unknown }).value : v;
      return {
        uploadFileName: ready.uploadFileName,
        pageCount: ready.pageCount ?? null,
        method: ready.extractMethod ?? ready.processingProviderId ?? null,
        documentTextLen: typeof ready.documentText === 'string' ? ready.documentText.length : 0,
        tenant_hint: extraction?.tenant_hint ?? null,
        fields: fields ? Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, pick(v)])) : null,
        storageStatus: ready.storageStatus,
        errorMessage: ready.errorMessage,
      };
    }, DEMO_PROFILE.id);

    expect(payload).toBeTruthy();
    writeFileSync(REPORT_OUT, JSON.stringify({ source: 'playwright-browser', ...payload }, null, 2));
    if (TEXT_DUMP) {
      const text = await page.evaluate((profileId) => {
        const key = `nexestate-ai-lease-queue-meta:${profileId}`;
        const raw = localStorage.getItem(key);
        if (!raw) return '';
        const items = JSON.parse(raw) as Array<{ documentText?: string; status?: string }>;
        const ready = items.find((row) => row.status === 'ready') ?? items[items.length - 1];
        return ready?.documentText ?? '';
      }, DEMO_PROFILE.id);
      writeFileSync(TEXT_DUMP, text, 'utf8');
    }
  });
});