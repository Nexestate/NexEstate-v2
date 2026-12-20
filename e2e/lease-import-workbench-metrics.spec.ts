import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import fs from 'node:fs';
import path from 'node:path';

type Metrics = {
  viewport: string;
  pageScrollHeight: number;
  pageClientHeight: number;
  pageScrollToFooter: number;
  dataPaneScrollHeight: number;
  dataPaneClientHeight: number;
  dataPaneScrollable: number;
  visibleTextInputs: number;
  visibleSelects: number;
  openDetailsGroups: number;
  docPaneHeight: number;
};

async function collectMetrics(page: import('@playwright/test').Page): Promise<Metrics> {
  return page.evaluate(() => {
    const wide = window.innerWidth >= 1024;
    const data = document.querySelector(
      wide ? '[data-testid="lease-import-data-pane"]' : '[data-testid="lease-import-data-pane-mobile"]',
    ) as HTMLElement | null;
    const doc = document.querySelector(
      wide ? '[data-testid="lease-import-doc-pane"]' : '[data-testid="lease-import-doc-pane-mobile"]',
    ) as HTMLElement | null;
    const inputs = data ? Array.from(data.querySelectorAll('input:not([type="hidden"])')) : [];
    const visibleInputs = inputs.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }).length;
    const selects = data ? data.querySelectorAll('select').length : 0;
    const openDetails = data ? data.querySelectorAll('details[open]').length : 0;
    const footer = document.querySelector('button');
    const footerBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('המשך לאישור'),
    );
    const pageScrollToFooter = footerBtn
      ? Math.max(0, footerBtn.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.85)
      : 0;
    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      pageScrollHeight: document.documentElement.scrollHeight,
      pageClientHeight: window.innerHeight,
      pageScrollToFooter,
      dataPaneScrollHeight: data?.scrollHeight ?? 0,
      dataPaneClientHeight: data?.clientHeight ?? 0,
      dataPaneScrollable: data ? data.scrollHeight - data.clientHeight : 0,
      visibleTextInputs: visibleInputs,
      visibleSelects: selects,
      openDetailsGroups: openDetails,
      docPaneHeight: doc?.getBoundingClientRect().height ?? 0,
    };
  });
}

test.describe('Lease import workbench metrics', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  async function gotoStep3(page: import('@playwright/test').Page) {
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: /3\.\s*בדיקת הנתונים/ }).click();
    await expect(page.getByRole('button', { name: 'ממוקד' })).toBeVisible();
    if (page.viewportSize() && page.viewportSize()!.width < 1024) {
      await page.getByRole('button', { name: 'נתוני חוזה' }).click();
      await page.locator('[data-testid="lease-import-data-pane-mobile"]').waitFor({ state: 'visible' });
    } else {
      await page.locator('[data-testid="lease-import-data-pane"]').waitFor({ state: 'visible' });
    }
  }

  for (const viewport of [
    { name: '1920x1080', width: 1920, height: 1080 },
    { name: '1440x900', width: 1440, height: 900 },
    { name: '1366x768', width: 1366, height: 768 },
    { name: 'mobile-390', width: 390, height: 844 },
  ]) {
    test(`metrics and screenshot @ ${viewport.name}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await gotoStep3(page);

      await expect(page.getByRole('button', { name: 'המשך לאישור' })).toBeVisible();
      const metrics = await collectMetrics(page);
      expect(metrics.visibleTextInputs).toBe(0);
      expect(metrics.dataPaneScrollHeight).toBeGreaterThan(0);
      if (viewport.width >= 1024) {
        expect(metrics.docPaneHeight).toBeGreaterThan(280);
      }

      const outDir = path.join('test-results', 'workbench-metrics');
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, `${viewport.name}.json`), JSON.stringify(metrics, null, 2));
      await page.screenshot({ path: path.join(outDir, `${viewport.name}.png`), fullPage: false });

      if (viewport.width < 1024) {
        await page.getByRole('button', { name: 'מסמך', exact: true }).click();
        await page.screenshot({ path: path.join(outDir, `${viewport.name}-doc-tab.png`), fullPage: false });
      }
    });
  }
});