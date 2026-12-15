import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const OUT = 'docs/screenshots/public/solutions';

const PAGES = [
  { path: '/', name: 'home' },
  { path: '/solutions', name: 'hub' },
  { path: '/solutions/brokers', name: 'brokers' },
  { path: '/solutions/agencies', name: 'agencies' },
  { path: '/solutions/owners', name: 'owners' },
  { path: '/solutions/managers', name: 'managers' },
  { path: '/solutions/buyers', name: 'buyers' },
  { path: '/contact', name: 'contact' },
  { path: '/prices', name: 'prices' },
  { path: '/calculator', name: 'calculator' },
  { path: '/market', name: 'market' },
];

for (const width of [390, 768, 1280]) {
  test.describe(`public visuals @ ${width}px`, () => {
    for (const { path, name } of PAGES) {
      test(`${name} ${width}`, async ({ page }) => {
        mkdirSync(OUT, { recursive: true });
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto(path);
        await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
        await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: true });
      });
    }
  });
}