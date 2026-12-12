import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { evidencePath } from './evidence';

const OUT = join(process.cwd(), evidencePath('phase8'));
const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
] as const;
const ROUTES = [
  { path: '/buyer', file: 'buyer-dashboard' },
  { path: '/buyer/shared', file: 'buyer-shared' },
  { path: '/buyer/settings', file: 'buyer-settings' },
] as const;
const COLOR_SCHEMES = ['dark', 'light'] as const;

test.describe.configure({ mode: 'serial', retries: 0 });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    for (const scheme of COLOR_SCHEMES) {
      test(`${route.file} @ ${vp.name}px (${scheme})`, async ({ page, browserName }) => {
        const buyer = await createUser('buyer', `p8b-${suffix()}`);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.emulateMedia({ colorScheme: scheme });
        await loginViaUi(page, buyer.email);
        await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        await expect(page.getByText('שגיאה באפליקציה')).toHaveCount(0);
        await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
        await expect(page.locator('main .animate-spin')).toHaveCount(0, { timeout: 30_000 });
        await page.screenshot({
          path: join(OUT, `${route.file}-${vp.name}-${browserName}-${scheme}.png`),
          fullPage: true,
        });
      });
    }
  }
}