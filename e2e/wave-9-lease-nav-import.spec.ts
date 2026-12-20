import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('Wave 9 — property lease nav & import shell', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('managed properties nav has no top-level lease import/drafts duplicates', async ({ page }) => {
    await page.goto('/broker/properties');
    await expect(page.getByRole('heading', { name: 'נכסים מנוהלים' })).toBeVisible();
    const menuBtn = page.getByRole('button', { name: 'תפריט' });
    if (await menuBtn.isVisible().catch(() => false)) {
      await menuBtn.click();
    }
    const sidebar = page.locator('aside');
    await expect(sidebar.getByRole('link', { name: /נכסים מנוהלים/ })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: /^ייבוא חוזה$/ })).toHaveCount(0);
    await expect(sidebar.getByRole('link', { name: /^טיוטות חוזה$/ })).toHaveCount(0);
  });

  test('quick actions expose lease import and drafts', async ({ page }) => {
    await page.goto('/broker/actions');
    await expect(page.getByRole('link', { name: 'ייבוא חוזה חכם' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'טיוטות חוזים' })).toBeVisible();
  });

  test('lease import with context query shows fullscreen control on PDF', async ({ page }) => {
    await page.goto('/broker/lease-import?property=demo-prop-1');
    await expect(page.getByRole('heading', { name: 'ייבוא חוזה' })).toBeVisible();
    const upload = page.locator('input[type="file"]').first();
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
    await upload.setInputFiles({
      name: 'demo-lease.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    });
    await expect(page.getByRole('button', { name: 'גודל מלא', exact: true }).first()).toBeVisible({ timeout: 30_000 });
  });

  test('legacy lease-import route still works', async ({ page }) => {
    await page.goto('/broker/lease-import');
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();
  });

  test('legacy lease-drafts route still works', async ({ page }) => {
    await page.goto('/broker/lease-drafts');
    await expect(page.getByText('טיוטת חוזה')).toBeVisible();
  });
});