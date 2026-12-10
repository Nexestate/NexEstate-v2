import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Quick Add: managed vs marketing wizard titles', async ({ page }) => {
  const broker = await createUser('broker', `p9-${suffix()}`);
  await loginViaUi(page, broker.email);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/broker/properties');
  await page.locator('main').getByRole('button', { name: 'נכס חדש' }).first().click();
  const managedDlg = page.getByRole('dialog').filter({ hasText: 'הוספת נכס מנוהל' });
  await expect(managedDlg).toBeVisible();
  await managedDlg.getByRole('button', { name: 'סגור' }).click();

  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).click();
  const marketingDlg = page.getByRole('dialog').filter({ hasText: 'הוספת נכס לשיווק' });
  await expect(marketingDlg).toBeVisible();
  await marketingDlg.getByRole('button', { name: 'סגור' }).click();
});

test('Auction create: no eligible properties empty state', async ({ page }) => {
  const broker = await createUser('broker', `p9a-${suffix()}`);
  await loginViaUi(page, broker.email);
  await page.goto('/broker/auctions');
  await page.getByRole('button', { name: 'מכרז חדש' }).click();
  await expect(page.getByText('אין כרגע נכסים המתאימים למכירה פומבית')).toBeVisible();
});