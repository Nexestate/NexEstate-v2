import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), 'docs', 'screenshots', 'phase8');

const VIEWPORTS = [
  { name: '320', width: 320, height: 640 },
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: '768', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 860 },
  { name: '1440', width: 1440, height: 900 },
] as const;

const ROUTES = [
  { path: '/broker', file: 'dashboard' },
  { path: '/broker/leads', file: 'crm-leads' },
  { path: '/broker/properties', file: 'property-workspace-list' },
  { path: '/broker/agreements', file: 'agreements' },
  { path: '/broker/settings', file: 'settings' },
] as const;

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

const COLOR_SCHEMES = ['dark', 'light'] as const;

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    for (const scheme of COLOR_SCHEMES) {
      test(`${route.file} @ ${vp.name}px (${scheme})`, async ({ page, browserName }) => {
        const broker = await createUser('broker', `p8-${suffix()}`);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.emulateMedia({ colorScheme: scheme });
        await loginViaUi(page, broker.email);
        if (scheme === 'light') {
          await page.evaluate(() => {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('nexestate.theme', 'light');
          });
        } else {
          await page.evaluate(() => {
            document.documentElement.classList.add('dark');
            localStorage.setItem('nexestate.theme', 'dark');
          });
        }
        await page.goto(route.path);
        await page.waitForLoadState('domcontentloaded');
        await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
        const file = join(OUT, `${route.file}-${vp.name}-${browserName}-${scheme}.png`);
        await page.screenshot({ path: file, fullPage: true });
      });
    }
  }
}