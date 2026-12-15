/**
 * Capture populated product screens from local QA demo build on :4173.
 * Prerequisites: npm run build:qa && npm run preview -- --port 4173
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.PUBLIC_PREVIEW_URL || 'http://localhost:4173';
const out = join(process.cwd(), 'public/landing/solutions');
mkdirSync(out, { recursive: true });

async function demoLogin(page, email, next) {
  await page.goto(`${base}/login?next=${encodeURIComponent(next)}`);
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.locator('input[type="password"]').fill('demo');
  await page.getByRole('button', { name: 'התחבר' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 });
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });

  // Ensure demo mode
  await page.goto(`${base}/login`);
  const demo = await page.getByText(/מצב Demo/).count();
  if (!demo) {
    console.error('Preview is not QA demo mode. Run: npm run build:qa && npm run preview -- --port 4173');
    process.exit(1);
  }

  await demoLogin(page, 'broker@demo.test', '/broker');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'brokers-dashboard.png'), fullPage: false });
  console.log('brokers-dashboard.png');

  await page.goto(`${base}/broker/leads`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'brokers-leads.png'), fullPage: false });
  console.log('brokers-leads.png');

  await page.goto(`${base}/broker/marketing-performance`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'brokers-marketing-performance.png'), fullPage: false });
  console.log('brokers-marketing-performance.png');

  await page.goto(`${base}/broker/properties`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'owners-properties.png'), fullPage: false });
  console.log('owners-properties.png');

  await page.goto(`${base}/broker/tasks`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'managers-tasks.png'), fullPage: false });
  console.log('managers-tasks.png');

  await page.goto(`${base}/broker/agreements`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'brokers-signing.png'), fullPage: false });
  console.log('brokers-signing.png');

  await page.evaluate(() => localStorage.clear());
  await demoLogin(page, 'buyer@demo.test', '/buyer');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'buyers-dashboard.png'), fullPage: false });
  console.log('buyers-dashboard.png');

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
