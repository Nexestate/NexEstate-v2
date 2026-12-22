import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('dashboard metrics drill-down', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('hero occupancy and expired leases open filtered lists', async ({ page }) => {
    await page.goto('/broker');
    await page.getByRole('link', { name: /תפוסה/ }).first().click();
    await expect(page).toHaveURL(/unitStatus=occupied|tab=units/);
    await page.goto('/broker');
    await page.getByRole('link', { name: /חוזים שפגו/ }).first().click();
    await expect(page).toHaveURL(/filter=expired/);
  });
});
