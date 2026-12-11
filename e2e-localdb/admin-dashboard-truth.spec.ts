import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, promoteLocalAdmin, suffix } from './helpers';

test.describe('Admin dashboard shows only real data', () => {
  test('dashboard loads (no infinite spinner) with real weekly activity', async ({ page }) => {
    const a = await createUser('buyer', `adm-truth-${suffix()}`);
    promoteLocalAdmin(a.id);
    await loginViaUi(page, a.email);
    await page.goto('/admin');
    await expect(page.getByText('פעילות ב-7 הימים האחרונים')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('התפלגות לפי תפקיד')).toBeVisible();
    await expect(page.getByText(a.email).first()).toBeVisible();
    await page.screenshot({ path: 'test-results/admin-truth/dashboard.png', fullPage: true });
  });

  test('review queue pages do not show fixture properties or no-op actions', async ({ page }) => {
    const a = await createUser('buyer', `adm-q-${suffix()}`);
    promoteLocalAdmin(a.id);
    await loginViaUi(page, a.email);
    for (const path of ['/admin/pending', '/admin/approved', '/admin/rejected']) {
      await page.goto(path);
      await expect(page.getByText('תור אישור נכסים אינו פעיל')).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('main')).not.toContainText('@email.com');
      await expect(page.getByRole('button', { name: 'אשר' })).toHaveCount(0);
    }
  });
});
