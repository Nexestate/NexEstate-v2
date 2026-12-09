import type { Page } from '@playwright/test';

const DEFAULT_PW = 'LocalE2E!2026Aa';

export async function registerAndLoginLocalBroker(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel(/אימייל|דוא"ל|email/i).fill(email);
  await page.getByLabel(/סיסמ|password/i).first().fill(DEFAULT_PW);
  const confirm = page.getByLabel(/אימות|confirm/i);
  if (await confirm.isVisible().catch(() => false)) await confirm.fill(DEFAULT_PW);
  await page.getByRole('button', { name: /הרשמה|יצירת חשבון/i }).click();
  await page.waitForURL(/\/(broker|login|dashboard)/, { timeout: 30_000 }).catch(() => {});
  if (page.url().includes('/login')) {
    await page.getByLabel(/אימייל/i).fill(email);
    await page.getByLabel(/סיסמ/i).fill(DEFAULT_PW);
    await page.getByRole('button', { name: /התחבר/i }).click();
  }
  await page.waitForURL(/\/broker/, { timeout: 30_000 });
}
