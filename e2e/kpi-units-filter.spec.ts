import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('KPI drill-down — units', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('property units tab filters on vacant KPI click', async ({ page }) => {
    await page.goto('/broker/properties/prop-3?tab=units');
    await page.getByRole('button', { name: /פנויות/ }).click();
    await expect(page.getByText('מציג יחידות:')).toBeVisible();
    await expect(page.getByText('סינון פעיל')).toBeVisible();
    await page.getByRole('button', { name: 'נקה סינון' }).click();
    await expect(page.getByText('מציג יחידות:')).not.toBeVisible();
  });
});