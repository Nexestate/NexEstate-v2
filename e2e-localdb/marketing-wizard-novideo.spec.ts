import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test.describe('Marketing wizard without video flag', () => {
  test('six steps — no video step label', async ({ page }) => {
    const broker = await createUser('broker', `novid-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
    await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible();
    await expect(page.getByText('סרטונים')).toHaveCount(0);
  });
});