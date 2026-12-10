import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test('marketing wizard + public listing screenshots', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `shot-${tag}`);
  await loginViaUi(page, broker.email);
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).click();
  await page.screenshot({ path: 'docs/screenshots/phase10/marketing-wizard-step1.png', fullPage: true });
  await page.getByLabel(/כותרת המודעה/).fill(`צילום ${tag}`);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel('עיר / יישוב *').fill('תל אביב');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.screenshot({ path: 'docs/screenshots/phase10/marketing-wizard-location.png', fullPage: true });
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.screenshot({ path: 'docs/screenshots/phase10/marketing-wizard-attributes.png', fullPage: true });
  await expect(page.getByText('מאפיינים לבחירה')).toBeVisible();
});