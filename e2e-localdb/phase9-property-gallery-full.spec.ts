import { test, expect } from '@playwright/test';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createUser, loginViaUi, pngBuffer, suffix } from './helpers';

test.describe.configure({ mode: 'serial' });

test('managed property: create without duplicate on retry navigation', async ({ page }) => {
  const broker = await createUser('broker', `p9g-${suffix()}`);
  await loginViaUi(page, broker.email);
  await page.goto('/broker/properties');
  await page.locator('main').getByRole('button', { name: 'נכס חדש' }).first().click();
  await page.getByLabel('שם הנכס *').fill(`גלריה מנוהל ${suffix()}`);
  await page.getByLabel('עיר *').fill('תל אביב');
  for (let i = 0; i < 5; i++) {
    const next = page.getByRole('button', { name: 'המשך' });
    if (await next.isVisible()) await next.click();
  }
  const createBtn = page.getByRole('button', { name: 'יצירת נכס מנוהל' });
  await createBtn.click();
  await expect(page).toHaveURL(/\/broker\/properties\//, { timeout: 60_000 });
  const url = page.url();
  await page.goto('/broker/properties');
  await page.locator('main').getByRole('button', { name: 'נכס חדש' }).first().click();
  await page.getByLabel('שם הנכס *').fill(`גלריה מנוהל B ${suffix()}`);
  await page.getByLabel('עיר *').fill('חיפה');
  for (let i = 0; i < 5; i++) {
    const next = page.getByRole('button', { name: 'המשך' });
    if (await next.isVisible()) await next.click();
  }
  await page.getByRole('button', { name: 'יצירת נכס מנוהל' }).click();
  await expect(page).toHaveURL(/\/broker\/properties\//, { timeout: 60_000 });
  expect(page.url()).not.toBe(url);
});

test('managed wizard shows uploader and accepts file', async ({ page }) => {
  const broker = await createUser('broker', `p9u-${suffix()}`);
  await loginViaUi(page, broker.email);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/broker/properties');
  await page.locator('main').getByRole('button', { name: 'נכס חדש' }).first().click();
  await expect(page.getByText('תמונות הנכס')).toBeVisible();
  const tmp = join(process.cwd(), 'test-results', `up-${suffix()}.png`);
  writeFileSync(tmp, pngBuffer());
  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.setInputFiles(tmp);
  await expect(page.getByText('ראשית').first()).toBeVisible({ timeout: 15_000 });
  try {
    unlinkSync(tmp);
  } catch {
    /* ignore */
  }
});

test('marketing property wizard opens from properties page', async ({ page }) => {
  const broker = await createUser('broker', `p9m-${suffix()}`);
  await loginViaUi(page, broker.email);
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).click();
  await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible({ timeout: 15_000 });
});