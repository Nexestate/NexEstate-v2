import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test('managed wizard shows image uploader and creates property', async ({ page }) => {
  const broker = await createUser('broker', `p9img-${suffix()}`);
  await loginViaUi(page, broker.email);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/broker/properties');
  await page.locator('main').getByRole('button', { name: 'נכס חדש' }).first().click();

  await expect(page.getByText('תמונות הנכס')).toBeVisible();

  await page.getByLabel('שם הנכס *').fill(`בדיקת תמונות ${suffix()}`);
  await page.getByLabel('עיר *').fill('תל אביב');

  for (let i = 0; i < 5; i++) {
    const next = page.getByRole('button', { name: 'המשך' });
    if (await next.isVisible()) await next.click();
  }
  await page.getByRole('button', { name: 'יצירת נכס מנוהל' }).click();
  await expect(page).toHaveURL(/\/broker\/properties\//, { timeout: 60_000 });
});