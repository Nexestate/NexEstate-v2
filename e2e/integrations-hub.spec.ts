import { test, expect } from '@playwright/test';
import { assertNoHorizontalOverflow, seedDemoSession } from './helpers';

const PROVIDERS = ['morning', 'icount', 'sumit', 'grow', 'cardcom', 'payplus', 'tranzila'];

test.describe('Settings — integrations hub', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('dedicated tab shows provider cards with logos and no unverified "connected" state', async ({ page }) => {
    await page.goto('/broker/settings?tab=integrations');
    const hub = page.getByTestId('integrations-hub');
    await expect(hub).toBeVisible();
    for (const slug of PROVIDERS) {
      const card = hub.locator(`[data-provider="${slug}"]`);
      await expect(card).toHaveAttribute('data-state', 'not_connected');
      await expect(card.getByRole('img')).toBeVisible();
      await expect(card).toContainText('לא מחובר');
    }
    for (const slug of ['sms', 'webhooks']) {
      await expect(hub.locator(`[data-provider="${slug}"]`)).toHaveAttribute('data-state', 'coming_soon');
    }
    await expect(hub.locator('[data-state="connected"], [data-state="sandbox"]')).toHaveCount(0);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/integrations-hub.png', fullPage: true });
  });

  test('settings drawer holds credentials, sandbox notice and provider docs', async ({ page }) => {
    await page.goto('/broker/settings?tab=integrations');
    await page.locator('[data-provider="cardcom"]').getByRole('button', { name: /חיבור/ }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toContainText('Sandbox');
    await expect(drawer.getByLabel('מספר מסוף')).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'תיעוד הספק' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });

  test('billing tab links to integrations', async ({ page }) => {
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'גבייה וחשבוניות' }).first().click();
    await expect(page.getByRole('button', { name: 'שמור פרטי גבייה' })).toBeVisible();
    await page.getByRole('button', { name: /מתבצע בלשונית «אינטגרציות»/ }).click();
    await expect(page.getByTestId('integrations-hub')).toBeVisible();
  });

  test('hub fits mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/broker/settings?tab=integrations');
    await expect(page.getByTestId('integrations-hub')).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
