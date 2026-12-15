import { expect, test } from '@playwright/test';

const WIDTHS = [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920] as const;

test.describe('public header navigation', () => {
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

  test('solutions dropdown exposes broker page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'פתרונות', exact: true }).click();
    const brokerItem = page.getByRole('menu', { name: 'פתרונות' }).getByRole('menuitem', { name: 'למתווכים' });
    await expect(brokerItem).toBeVisible();
    await brokerItem.click();
    await expect(page).toHaveURL(/\/solutions\/brokers/);
  });
});