import { expect, test } from '@playwright/test';

test.describe('public UAT hotfix', () => {
  test('static crawler shell is not visible after React loads', async ({ page }) => {
    await page.goto('/solutions/brokers');
    await page.waitForSelector('.landing-public-header');
    const shell = page.locator('#public-static-content');
    await expect(shell).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  });

  test('pro solutions dropdown navigates to brokers', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'פתרונות מקצועיים', exact: true }).click();
    await page.getByRole('menuitem', { name: 'מתווכים' }).click();
    await expect(page).toHaveURL(/\/solutions\/brokers/);
  });

  test('footer contact scrolls to top on navigation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.evaluate(() => {
      document.documentElement.style.minHeight = '5000px';
      document.body.style.minHeight = '5000px';
      window.scrollTo(0, 1800);
      window.dispatchEvent(new Event('scroll'));
    });
    await page.getByRole('contentinfo').getByRole('link', { name: 'יצירת קשר', exact: true }).click();
    await expect(page).toHaveURL(/\/contact/);
    await page.waitForFunction(() => window.scrollY < 120);
  });

  test('built HTML contains no visible crawler nav block', async ({ page }) => {
    await page.goto('/market');
    await page.waitForSelector('.landing-public-header');
    const text = await page.locator('body').innerText();
    expect(text).not.toContain('תוכן סטטי לזחלנים');
    expect(text).not.toContain('לחוויה מלאה נדרש דפדפן מודרני');
  });
});