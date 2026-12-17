import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, promoteLocalAdmin, suffix } from './helpers';

test.describe('admin support access', () => {
  test('broker sees access denied; admin reaches פניות ותמיכה', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `deny-${tag}`);
    await loginViaUi(page, broker.email);
    await page.goto('/admin/support');
    await expect(page.getByRole('heading', { name: 'אין הרשאה לעמוד זה' })).toBeVisible({
      timeout: 20_000,
    });

    const admin = await createUser('broker', `ok-${tag}`);
    promoteLocalAdmin(admin.id);
    await loginViaUi(page, admin.email, { resetSession: true });
    await page.goto('/admin/support');
    await expect(page.getByRole('heading', { name: 'פניות ותמיכה' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('פניות מהאתר הציבורי')).toBeVisible();
  });
});
