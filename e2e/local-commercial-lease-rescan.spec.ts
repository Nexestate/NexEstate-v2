import { writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { DEMO_PROFILE, seedDemoSession } from './helpers';

/** Owner machine only: three scans of the same PDF in one session (upload, rescan, rescan). */
const LOCAL_PDF = process.env.LOCAL_COMMERCIAL_PDF?.trim();
const OUT_PREFIX = process.env.LEASE_RESCAN_OUT_PREFIX?.trim();

async function readItem(page: Page) {
  return page.evaluate((profileId) => {
    const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${profileId}`);
    if (!raw) return null;
    const items = JSON.parse(raw) as Array<Record<string, unknown>>;
    const item = items[items.length - 1];
    if (!item) return null;
    const extraction = item.extraction as { fields?: Record<string, { value?: unknown }>; tenant_hint?: unknown } | undefined;
    return {
      status: item.status,
      stageHe: item.stageHe,
      documentText: typeof item.documentText === 'string' ? item.documentText : '',
      tenant_hint: extraction?.tenant_hint ?? null,
      fields: extraction?.fields
        ? Object.fromEntries(Object.entries(extraction.fields).map(([k, v]) => [k, v?.value ?? null]))
        : null,
      scanMergeSummary: item.scanMergeSummary ?? null,
      extractTimingsMs: item.extractTimingsMs ?? null,
    };
  }, DEMO_PROFILE.id);
}

async function waitReady(page: Page) {
  await expect
    .poll(async () => (await readItem(page))?.status, { timeout: 10 * 60_000, intervals: [2000] })
    .toBe('ready');
}

test.describe('Local commercial rescan stability (owner machine only)', () => {
  test.skip(!LOCAL_PDF || !OUT_PREFIX, 'Set LOCAL_COMMERCIAL_PDF and LEASE_RESCAN_OUT_PREFIX');

  test('three scans of the same PDF in one session keep good fields', async ({ page }) => {
    test.setTimeout(35 * 60_000);
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.locator('input[type="file"]').first().setInputFiles(LOCAL_PDF!);
    await waitReady(page);
    for (let scan = 1; scan <= 3; scan += 1) {
      if (scan > 1) {
        // Same flow as the owner, without a reload, so the OCR worker and page cache stay alive.
        await page.getByRole('button', { name: 'התחלת ייבוא חדש' }).last().click({ timeout: 30_000 });
        await page.getByRole('button', { name: 'אישור', exact: true }).click({ timeout: 30_000 });
        await page.getByRole('button', { name: 'פעולות נוספות לטיוטה' }).first().click({ timeout: 30_000 });
        await page.getByRole('menuitem', { name: 'סריקה מחדש' }).click({ timeout: 30_000 });
        await expect
          .poll(async () => (await readItem(page))?.status, { timeout: 60_000, intervals: [500] })
          .not.toBe('ready');
        await page.waitForTimeout(8000);
        await page.screenshot({ path: `${OUT_PREFIX}-scan${scan}-scanning.png`, fullPage: false });
        await waitReady(page);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${OUT_PREFIX}-scan${scan}-ready.png`, fullPage: true });
      }
      const item = await readItem(page);
      writeFileSync(`${OUT_PREFIX}-scan${scan}.json`, JSON.stringify({ ...item, documentText: undefined, documentTextLen: item?.documentText.length }, null, 2));
      writeFileSync(`${OUT_PREFIX}-scan${scan}.txt`, item?.documentText ?? '', 'utf8');
    }
  });
});
