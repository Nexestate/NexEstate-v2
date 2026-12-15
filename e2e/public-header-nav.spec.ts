import { expect, test } from '@playwright/test';

const WIDTHS = [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920] as const;

test.describe('public header navigation', () => {
  test.setTimeout(60_000);

  for (const width of WIDTHS) {
    test(`no horizontal overflow @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await page.waitForSelector('.landing-public-header');
      const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      expect(docOverflow).toBe(true);
      if (width >= 1024) {
        await expect(page.getByRole('navigation', { name: 'ניווט ראשי' })).toBeVisible();
      }
    });
  }

  test('desktop dropdown panels are visible when expanded', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const labels = ['חיפוש נכסים', 'למפרסמים', 'פתרונות מקצועיים', 'מידע וכלים', 'עזרה'] as const;
    for (const label of labels) {
      await page.getByRole('button', { name: label, exact: true }).click();
      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      const box = await menu.boundingBox();
      expect(box, `${label} menu clipped`).toBeTruthy();
      expect(box!.height, `${label} menu height`).toBeGreaterThan(40);
      await page.keyboard.press('Escape');
    }
  });

  test('solutions dropdown exposes broker page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'פתרונות מקצועיים', exact: true }).click();
    const brokerItem = page.getByRole('menu', { name: 'פתרונות מקצועיים' }).getByRole('menuitem', { name: 'מתווכים' });
    await expect(brokerItem).toBeVisible();
    await brokerItem.click();
    await expect(page).toHaveURL(/\/solutions\/brokers/);
  });
});