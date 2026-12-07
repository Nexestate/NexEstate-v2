import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const DEMO_PROFILE = {
  id: 'demo-user-qa',
  email: 'qa@nexestate.local',
  full_name: 'QA Broker',
  role: 'broker' as const,
};

export async function seedDemoSession(page: Page) {
  await page.goto('/login');
  const dismiss = page.getByRole('button', { name: 'הבנתי' });
  if (await dismiss.isVisible().catch(() => false)) await dismiss.click();
  await expect(page.getByText('מצב Demo')).toBeVisible({ timeout: 15_000 });
  await page.evaluate((profile) => {
    localStorage.setItem('nexestate-demo-user', JSON.stringify(profile));
  }, DEMO_PROFILE);
  await page.goto('/broker');
  await expect(page).toHaveURL(/\/broker/);
}