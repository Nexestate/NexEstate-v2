import { expect, test } from '@playwright/test';

test.describe('Contextual popup', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('does not show on broker dashboard', async ({ page }) => {
    await page.goto('/broker');
    await page.waitForTimeout(500);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('can dismiss on solutions page', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('nexestate_prompt_dismiss_/solutions/brokers'));
    await page.goto('/solutions/brokers');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'סגירה' }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('Calculator public UX', () => {
  test('shows formula disclaimer and yield labels at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/calculator');
    await expect(page.getByRole('heading', { name: 'מחשבון תשואה' })).toBeVisible();
    await expect(page.getByText('תשואה ברוטו על מחיר נכס')).toBeVisible();
    await expect(page.getByText(/אינן מבטיחות תשואה/)).toBeVisible();
  });
});