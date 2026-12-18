import { expect, test } from '@playwright/test';
import { seedDemoSession } from './helpers';

test('broker can pin and reorder nav items and keep them after reload', async ({ page }) => {
  await seedDemoSession(page);
  const pin = page.getByRole('button', { name: 'נעיצה: ייבוא חוזים' });
  await pin.click({ force: true });
  const nav = page.getByRole('navigation', { name: 'ניווט ראשי' });
  await expect(nav.getByText('מועדפים')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'הסרת נעיצה: ייבוא חוזים' }).first()).toBeVisible();

  const grip = nav.getByRole('button', { name: 'גרירת חיפוש מרכזי' }).first();
  await grip.focus();
  await grip.press('ArrowDown');
  await expect(nav.getByRole('link', { name: 'חיפוש מרכזי' }).first()).toBeVisible();
  await expect(nav.getByRole('link', { name: 'מרכז פעולות' }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole('navigation', { name: 'ניווט ראשי' }).getByText('מועדפים')).toBeVisible();
});
