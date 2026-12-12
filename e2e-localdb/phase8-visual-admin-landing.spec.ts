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

const ADMIN_ROUTES = [
  { path: '/admin', file: 'admin-dashboard' },
  { path: '/admin/users', file: 'admin-users' },
] as const;

const LANDING = { path: '/', file: 'landing-home' } as const;

test.describe.configure({ mode: 'serial', retries: 1 });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

for (const route of ADMIN_ROUTES) {
  for (const vp of VIEWPORTS) {
    test(`admin ${route.file} @ ${vp.name}px`, async ({ page, browserName }) => {
      const admin = await createUser('superadmin', `p8a-${suffix()}`);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await loginViaUi(page, admin.email);
      await page.goto(route.path);
      await page.waitForLoadState('domcontentloaded');
      await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
      await page.screenshot({
        path: join(OUT, `${route.file}-${vp.name}-${browserName}-light.png`),
        fullPage: true,
      });
    });
  }
}

for (const vp of VIEWPORTS) {
  test(`landing ${LANDING.file} @ ${vp.name}px`, async ({ page, browserName }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(LANDING.path);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('body')).toBeVisible();
    await expect(page.getByText('חתימה דיגיטלית').first()).toBeVisible();
    await expect(page.getByText(/10,000\+|₪50M\+|99\.9%/)).toHaveCount(0);
    await page.screenshot({
      path: join(OUT, `${LANDING.file}-${vp.name}-${browserName}-light.png`),
      fullPage: true,
    });
  });
}