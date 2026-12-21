import { expect, test } from '@playwright/test';
import { openMobileNav, seedDemoSession } from './helpers';

test('broker can pin and reorder nav items and keep them after reload', async ({ page }) => {
  await seedDemoSession(page);
  await expect(page).toHaveURL(/\/broker\/?$/);
  await openMobileNav(page);
  const nav = page.getByRole('complementary').filter({ visible: true }).getByRole('navigation', { name: 'ניווט ראשי' });
  const pin = nav.getByRole('button', { name: 'נעיצה: מרכז פעולות' });
  await expect(pin).toBeVisible();
  await pin.click();
  await expect(nav.getByText('מועדפים')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'הסרת נעיצה: מרכז פעולות' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'אפשרויות משתמש ותפריט' }).filter({ visible: true }).first().click();
  await page.getByRole('menuitem', { name: 'התאמה אישית של התפריט' }).click();
  await expect(page.getByText('מצב התאמה אישית').filter({ visible: true })).toBeVisible();
  const grip = nav.getByRole('button', { name: 'גרירת חיפוש מרכזי' }).first();
  await grip.focus();
  await grip.press('ArrowDown');
  await expect(nav.getByRole('link', { name: 'חיפוש מרכזי' }).first()).toBeVisible();
  await expect(nav.getByRole('link', { name: 'מרכז פעולות' }).first()).toBeVisible();

  await page.reload();
  await openMobileNav(page);
  await expect(
    page.getByRole('complementary').filter({ visible: true }).getByRole('navigation', { name: 'ניווט ראשי' }).getByText('מועדפים'),
  ).toBeVisible();
});
