import { expect, test } from '@playwright/test';

test.describe('public scroll restoration', () => {
  test('forward navigation resets scroll; back restores position', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => {
      document.documentElement.style.minHeight = '5000px';
      document.body.style.minHeight = '5000px';
      window.scrollTo(0, 1800);
    });
    await page.waitForFunction(() => window.scrollY > 1200);
    await page.getByRole('contentinfo').getByRole('link', { name: 'יצירת קשר', exact: true }).click();
    await expect(page).toHaveURL(/\/contact/);
    await page.waitForFunction(() => window.scrollY < 120);

    await page.goBack();
    await expect(page).toHaveURL(/\//);
    await page.waitForFunction(() => window.scrollY > 1200);
  });

  test('query-only market filter change preserves scroll', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/market?type=sale');
    await page.evaluate(() => {
      document.documentElement.style.minHeight = '4000px';
      document.body.style.minHeight = '4000px';
      window.scrollTo(0, 800);
      window.dispatchEvent(new Event('scroll'));
    });
    await page.waitForFunction(() => window.scrollY > 600);

    const yBefore = await page.evaluate(() => window.scrollY);

    await page.getByRole('button', { name: 'חיפוש נכסים', exact: true }).click();
    await page.getByRole('menuitem', { name: 'נכסים להשכרה' }).click();

    await expect(page).toHaveURL(/type=rent/);
    const yAfter = await page.evaluate(() => window.scrollY);
    expect(yAfter, 'query-only filter change must not reset scroll to top').toBeGreaterThan(300);
    expect(Math.abs(yAfter - yBefore), `scroll drift before=${yBefore} after=${yAfter}`).toBeLessThan(220);
  });
});