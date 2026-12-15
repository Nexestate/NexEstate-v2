import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const WIDTHS = [320, 390, 768, 1024, 1280, 1366, 1440, 1920] as const;
const OUT = join(process.cwd(), 'docs', 'screenshots', 'public', 'nav', 'after');

test.describe('capture public header screenshots', () => {
  test.describe.configure({ mode: 'serial', timeout: 60_000 });

  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  for (const width of WIDTHS) {
    test(`header @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await page.waitForSelector('.landing-public-header');
      await page.screenshot({
        path: join(OUT, `header-${width}.png`),
        fullPage: false,
        clip: { x: 0, y: 0, width, height: Math.min(120, 900) },
      });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      expect(overflow).toBe(true);
    });
  }
});