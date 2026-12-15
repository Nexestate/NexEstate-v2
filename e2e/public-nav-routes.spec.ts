import { expect, test } from '@playwright/test';

const DESKTOP_NAV_TARGETS: { menu: string; item: string; url: RegExp }[] = [
  { menu: 'חיפוש נכסים', item: 'נכסים למכירה', url: /\/market\?type=sale/ },
  { menu: 'חיפוש נכסים', item: 'נכסים להשכרה', url: /\/market\?type=rent/ },
  { menu: 'למפרסמים', item: 'פרסום נכס', url: /\/register/ },
  { menu: 'פתרונות מקצועיים', item: 'רוכשי נכסים', url: /\/solutions\/buyers/ },
  { menu: 'פתרונות מקצועיים', item: 'מתווכים', url: /\/solutions\/brokers/ },
  { menu: 'מידע וכלים', item: 'מחירי שוק', url: /\/prices/ },
];

test.describe('public nav destinations', () => {
  test('desktop dropdown routes resolve', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    for (const { menu, item, url } of DESKTOP_NAV_TARGETS) {
      await page.getByRole('button', { name: menu, exact: true }).click();
      await page.getByRole('menuitem', { name: item }).click();
      await expect(page).toHaveURL(url);
      await page.goto('/');
    }
  });
});