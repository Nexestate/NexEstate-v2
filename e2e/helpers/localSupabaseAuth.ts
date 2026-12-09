import type { Page } from '@playwright/test';

const DEFAULT_PW = 'LocalE2E!2026Aa';

const emailField = (page: Page) => page.getByLabel(/דוא"ל|אימייל|email/i);
const passwordField = (page: Page) =>
  page.locator('input[type="password"], input[placeholder="••••••••"]').first();

async function dismissLoginChrome(page: Page) {
  const dismiss = page.getByRole('button', { name: /הבנתי|סגור/i });
  if (await dismiss.first().isVisible().catch(() => false)) {
    await dismiss.first().click();
  }
}

export async function loginLocalBroker(page: Page, email: string, password = DEFAULT_PW) {
  await page.goto('/login');
  await dismissLoginChrome(page);
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await page.getByRole('button', { name: /התחבר/i }).click();
  await page.waitForURL(/\/broker/, { timeout: 30_000 });
}

export async function registerAndLoginLocalBroker(page: Page, email: string) {
  await page.goto('/register');
  await dismissLoginChrome(page);
  await emailField(page).fill(email);
  await passwordField(page).fill(DEFAULT_PW);
  const confirm = page.getByLabel(/אימות|confirm/i);
  if (await confirm.isVisible().catch(() => false)) await confirm.fill(DEFAULT_PW);
  await page.getByRole('button', { name: /הרשמה|יצירת חשבון/i }).click();
  await page.waitForURL(/\/(broker|login|dashboard)/, { timeout: 30_000 }).catch(() => {});
  if (page.url().includes('/login')) {
    await emailField(page).fill(email);
    await passwordField(page).fill(DEFAULT_PW);
    await page.getByRole('button', { name: /התחבר/i }).click();
  }
  await page.waitForURL(/\/broker/, { timeout: 30_000 });
}