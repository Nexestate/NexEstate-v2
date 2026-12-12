import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

/**
 * Synthetic connection rows (no credentials) for one throwaway local broker, one per display state.
 * Nothing here calls a provider or the save/test edge function.
 */
const DAY = 86_400_000;
const PHASE = process.env.AUDIT_PHASE || 'after';
const OUT = evidencePath('audit', PHASE, 'integrations');

test('integrations hub renders every display state from real rows', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const broker = await createUser('broker', `int-${suffix()}`);
  const now = Date.now();
  const rows = [
    { provider_slug: 'morning', status: 'connected', credentials_environment: 'sandbox', last_tested_at: new Date(now - DAY).toISOString() },
    { provider_slug: 'icount', status: 'disconnected', last_error: 'synthetic: invalid credentials' },
    { provider_slug: 'grow', status: 'connected', credentials_environment: 'sandbox', last_tested_at: new Date(now - 200 * DAY).toISOString() },
    { provider_slug: 'cardcom', status: 'error' },
  ].map((r) => ({
    manager_id: broker.id,
    credentials_encrypted: {},
    credentials_environment: 'sandbox',
    last_error: null,
    last_tested_at: null,
    ...r,
  }));
  const { error } = await serviceClient().from('business_integration_connections').insert(rows);
  expect(error).toBeNull();

  await loginViaUi(page, broker.email);
  const expected: Record<string, string> = {
    morning: 'sandbox',
    icount: 'error',
    grow: 'action_required',
    cardcom: 'error',
    sumit: 'not_connected',
    payplus: 'not_connected',
    tranzila: 'not_connected',
    sms: 'coming_soon',
    webhooks: 'coming_soon',
  };

  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => localStorage.setItem('nexestate-theme', t), theme);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 960 });
      await page.goto('/broker/settings?tab=integrations');
      const hub = page.getByTestId('integrations-hub');
      await expect(hub.locator('[data-provider="morning"]')).toHaveAttribute('data-state', 'sandbox');
      for (const [slug, state] of Object.entries(expected)) {
        await expect(hub.locator(`[data-provider="${slug}"]`), slug).toHaveAttribute('data-state', state);
      }
      await expect(hub.locator('[data-state="connected"]')).toHaveCount(0);
      await expect(hub.getByText('מחוברים: 0')).toBeVisible();
      await expect(hub.getByText('סביבת בדיקות: 1')).toBeVisible();
      for (const img of await hub.getByRole('img').all()) {
        expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${OUT}/hub-${theme}-${width}.png`, fullPage: true });
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/broker/settings?tab=integrations');
  await page.locator('[data-provider="icount"]').getByRole('button', { name: /תיקון החיבור/ }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('alert')).toContainText('הבדיקה האחרונה מול הספק נכשלה');
  await expect(drawer).not.toContainText('synthetic: invalid credentials');
  await expect(drawer.getByLabel('מפתח API')).toBeVisible();
  await page.screenshot({ path: `${OUT}/drawer-error-light-390.png` });
  await page.keyboard.press('Escape');

  await page.locator('[data-provider="morning"]').getByRole('button', { name: /ניהול החיבור/ }).click();
  await drawer.getByRole('button', { name: 'ניתוק' }).click();
  await expect(drawer.getByRole('alertdialog')).toContainText('פרטי ההתחברות השמורים יימחקו');
  await page.screenshot({ path: `${OUT}/drawer-disconnect-confirm-light-390.png` });
  await drawer.getByRole('button', { name: 'ביטול' }).click();
  await expect(drawer.getByRole('alertdialog')).toHaveCount(0);
});
