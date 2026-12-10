import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), 'docs', 'screenshots', 'phase8');

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1280', width: 1280, height: 860 },
] as const;

const ROUTES = [
  { id: 'dashboard', path: '/broker', label: 'dashboard' },
  { id: 'leads', path: '/broker/leads', label: 'crm-leads' },
  { id: 'properties', path: '/broker/properties', label: 'managed-properties' },
  { id: 'agreements', path: '/broker/agreements', label: 'agreements' },
] as const;

test.describe('Phase 8 visual snapshots (synthetic)', () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  for (const vp of VIEWPORTS) {
    for (const route of ROUTES) {
      test(`${route.label} @ ${vp.name}px`, async ({ page }) => {
        const broker = await createUser('broker', `vis-${suffix()}`);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await loginViaUi(page, broker.email);
        await page.goto(route.path);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('main')).toBeVisible();
        await page.screenshot({
          path: join(OUT, `${route.label}-${vp.name}-light.png`),
          fullPage: true,
        });
      });
    }
  }
});