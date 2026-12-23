import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const DEMO_PROFILE = {
  id: 'demo-user-qa',
  email: 'qa@nexestate.local',
  full_name: 'QA Broker',
  role: 'broker' as const,
};

export async function openMobileNav(page: Page) {
  const menu = page.getByRole('button', { name: 'תפריט' });
  await expect(page.locator('main')).toBeVisible();
  if (!(await menu.isVisible().catch(() => false))) return;
  const drawer = page.getByRole('complementary').filter({ visible: true }).first();
  if (await drawer.isVisible().catch(() => false)) return;
  await menu.click();
  try {
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('body')).toHaveClass(/mobile-menu-open/);
  } catch {
    if (await drawer.isVisible().catch(() => false)) {
      await page.keyboard.press('Escape').catch(() => undefined);
    }
    await menu.click();
    await expect(drawer).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('body')).toHaveClass(/mobile-menu-open/);
  }
}

export async function seedDemoSession(page: Page) {
  await page.goto('/login');
  const dismiss = page.getByRole('button', { name: 'הבנתי' });
  if (await dismiss.isVisible().catch(() => false)) await dismiss.click();
  await expect(page.getByText(/מצב הדגמה|מצב Demo/)).toBeVisible({ timeout: 15_000 });
  await page.evaluate((profile) => {
    localStorage.setItem('nexestate-demo-user', JSON.stringify(profile));
  }, DEMO_PROFILE);
  await page.goto('/broker');
  await expect(page).toHaveURL(/\/broker/);
}

/** Header toggle on ≥sm; on phones the toggle lives in the bottom-nav «עוד» sheet. */
export async function toggleTheme(page: Page) {
  const toggle = page.getByRole('button', { name: /עבור למצב/ }).filter({ visible: true });
  if ((await toggle.count()) === 0) {
    await page.getByRole('button', { name: 'עוד', exact: true }).filter({ visible: true }).last().click();
  }
  await page.getByRole('button', { name: /עבור למצב/ }).filter({ visible: true }).first().click();
}

export async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth + 2;
  });
  expect(overflow).toBe(false);
}

/** Toggle managed-property list in sidebar (label flips when already open on /broker/properties). */
export async function ensureManagedPropertyListOpen(page: Page) {
  await openMobileNav(page);
  const trees = page.getByRole('button', { name: 'פתח תפריט נכס' });
  if ((await trees.count()) > 0) return;
  await page.getByRole('button', { name: /רשימת נכסים/ }).click();
  await expect(trees.first()).toBeVisible({ timeout: 10_000 });
}

export async function expectManagedPropertyCount(page: Page, min: number) {
  await page.goto('/broker/properties');
  await ensureManagedPropertyListOpen(page);
  const sidebar = page.getByRole('complementary');
  const managedLinks = sidebar.locator('a[href^="/broker/properties/prop-"]');
  await expect(managedLinks).toHaveCount(min, { timeout: 10_000 });
}