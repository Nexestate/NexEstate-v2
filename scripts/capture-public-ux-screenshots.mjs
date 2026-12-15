/**
 * Local visual capture for owner review — uses running preview on :4173.
 * Usage: node scripts/capture-public-ux-screenshots.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.PUBLIC_PREVIEW_URL || 'http://localhost:4173';
const outRoot = join(process.cwd(), 'docs/screenshots/public');

const pages = [
  ['solutions/hub.png', '/solutions'],
  ['solutions/brokers-full.png', '/solutions/brokers'],
  ['solutions/agencies-full.png', '/solutions/agencies'],
  ['solutions/owners-full.png', '/solutions/owners'],
  ['solutions/managers-full.png', '/solutions/managers'],
  ['solutions/buyers-full.png', '/solutions/buyers'],
  ['legal/terms.png', '/terms'],
  ['legal/privacy.png', '/privacy'],
  ['footer/home-footer.png', '/'],
];

const dropdowns = [
  'חיפוש נכסים',
  'למפרסמים',
  'פתרונות מקצועיים',
  'מידע וכלים',
  'עזרה',
];

async function main() {
  mkdirSync(join(outRoot, 'solutions'), { recursive: true });
  mkdirSync(join(outRoot, 'legal'), { recursive: true });
  mkdirSync(join(outRoot, 'nav'), { recursive: true });
  mkdirSync(join(outRoot, 'footer'), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });

  for (const [file, path] of pages) {
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    if (path === '/') {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(400);
      await page.locator('footer').screenshot({ path: join(outRoot, file) });
    } else {
      await page.screenshot({ path: join(outRoot, file), fullPage: true });
    }
    console.log('wrote', file);
  }

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  for (const label of dropdowns) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForTimeout(200);
    const safe = label.replace(/\s+/g, '-');
    await page.screenshot({ path: join(outRoot, 'nav', `dropdown-${safe}.png`) });
    await page.keyboard.press('Escape');
    console.log('wrote dropdown', label);
  }

  // Responsive spot checks on brokers
  for (const w of [390, 768, 1024, 1920]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`${base}/solutions/brokers`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: join(outRoot, 'solutions', `brokers-${w}.png`) });
    console.log('wrote brokers', w);
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
