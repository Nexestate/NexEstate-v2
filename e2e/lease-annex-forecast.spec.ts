import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('lease annex and contractual forecast', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('leases page shows contractual forecast and annex upload entry', async ({ page }) => {
    await page.goto('/broker/leases');
    await expect(page.getByRole('heading', { name: 'ניהול חוזים' }).first()).toBeVisible();
    await expect(page.getByText('הכנסה חוזית צפויה (6 חודשים)')).toBeVisible();
    await expect(page.getByText('זו אינה הכנסה שהתקבלה בפועל')).toBeVisible();
    await expect(page.getByRole('link', { name: /נספח|העלאת נספח/ }).first()).toBeVisible();
  });

  test('annex query shows existing-lease upload banner', async ({ page }) => {
    await page.goto('/broker/lease-import?annexFor=lease-demo-1');
    await expect(page.getByRole('heading', { name: 'ייבוא חוזה' })).toBeVisible();
    await expect(page.getByText('העלאת נספח לחוזה קיים')).toBeVisible();
  });
});
