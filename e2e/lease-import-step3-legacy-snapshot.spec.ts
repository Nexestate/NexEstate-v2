import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import { leaseImportAdvanceToReviewStep, leaseImportOpenAllContractDetails } from './helpers/leaseImportFlow';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Run against PR #195 preview:
 * PLAYWRIGHT_BASE_URL=http://127.0.0.1:4175 npx playwright test e2e/lease-import-step3-legacy-snapshot.spec.ts
 */
test.describe('Lease import step 3 legacy (#195) snapshot', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('screenshot and input count @ 1920x1080', async ({ page }) => {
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
    await page.waitForTimeout(800);

    const metrics = await page.evaluate(() => {
      const visibleInputs = Array.from(document.querySelectorAll('input:not([type="hidden"])')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).length;
      const allInputs = document.querySelectorAll('input:not([type="hidden"])').length;
      const bodyH = document.body.scrollHeight;
      const docH = document.documentElement.scrollHeight;
      const footerBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('המשך לאישור'),
      );
      const pageScrollToFooter = footerBtn
        ? Math.max(0, footerBtn.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.85)
        : 0;
      return { visibleInputs, allInputs, bodyScrollHeight: bodyH, pageScrollHeight: docH, pageScrollToFooter };
    });

    const outDir = path.join(process.cwd(), 'docs', 'wave-10b-screenshots');
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: path.join(outDir, '195-step3-1920x1080-before.png'), fullPage: true });
    fs.writeFileSync(
      path.join(outDir, '195-step3-legacy-metrics.json'),
      JSON.stringify({ viewport: '1920x1080', ...metrics }, null, 2),
    );

    expect(metrics.allInputs).toBeGreaterThan(5);
  });
});