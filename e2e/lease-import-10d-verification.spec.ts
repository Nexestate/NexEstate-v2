import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import fs from 'node:fs';
import path from 'node:path';

test.describe('Lease import 10d verification', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('step 3 accordions closed, metrics, footer, draft decisions @ 1920', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: /3\.\s*בדיקת הנתונים/ }).click();
    await expect(page.getByRole('button', { name: 'ממוקד' })).toBeVisible();
    await page.getByRole('button', { name: 'סגירת הכל' }).click();

    const openDetails = await page.locator('[data-testid="lease-import-data-pane"] details[open]').count();
    expect(openDetails).toBe(0);

    const metrics = await page.evaluate(() => {
      const footerBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('המשך לאישור'),
      );
      const pageScrollToFooter = footerBtn
        ? Math.max(0, footerBtn.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.85)
        : 0;
      const data = document.querySelector('[data-testid="lease-import-data-pane"]') as HTMLElement | null;
      return {
        pageScrollToFooter,
        dataPaneScrollHeight: data?.scrollHeight ?? 0,
        dataPaneClientHeight: data?.clientHeight ?? 0,
      };
    });

    const outDir = path.join('docs', 'wave-10c-screenshots');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'step3-accordions-closed-1920.json'), JSON.stringify(metrics, null, 2));
    await page.screenshot({
      path: path.join(outDir, 'step3-accordions-closed-1920.png'),
      fullPage: false,
    });

    await expect(page.getByRole('button', { name: 'המשך לאישור' })).toBeVisible();
    const jumpDecisions = page.getByRole('button', { name: 'מעבר להחלטות הנדרשות' });
    if ((await jumpDecisions.count()) > 0) {
      await expect(jumpDecisions).toBeVisible();
    }
  });

  test('document source link updates PDF page when available', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: /3\.\s*בדיקת הנתונים/ }).click();
    const link = page.getByRole('button', { name: /במסמך · עמוד \d+/ }).first();
    if ((await link.count()) === 0) {
      test.skip(true, 'No sourced field with page in synthetic fixture');
    }
    await link.click();
    await expect(page.getByTestId('lease-pdf-current-page')).toBeVisible();
  });
});