import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { evidencePath } from './evidence';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const OUT = join(process.cwd(), evidencePath('phase10'));

test.describe('Phase 10 screenshots (synthetic)', () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  test('reels desktop + mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reels');
    await expect(page.getByRole('heading', { name: 'סרטוני נכסים' })).toBeVisible();
    await page.screenshot({ path: join(OUT, 'reels-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: join(OUT, 'reels-desktop.png'), fullPage: true });
  });

  test('broker public profile', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `shot-${tag}`);
    const admin = serviceClient();
    const slug = `shot-${tag}`;
    await admin.from('broker_public_profiles').insert({
      user_id: broker.id,
      slug,
      trade_name: `מתווך סינתטי ${tag}`,
      headline: 'דוגמה לפרופיל',
      is_published: true,
      published_at: new Date().toISOString(),
    });
    await page.goto(`/agent/${slug}`);
    await expect(page.getByText(`מתווך סינתטי ${tag}`)).toBeVisible();
    await page.screenshot({ path: join(OUT, 'broker-profile.png'), fullPage: true });
  });

  test('settings marketing tab', async ({ page }) => {
    const broker = await createUser('broker', `setshot-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).click();
    await page.screenshot({ path: join(OUT, 'broker-settings-profile.png'), fullPage: true });
  });
});