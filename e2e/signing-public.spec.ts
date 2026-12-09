import { test, expect } from '@playwright/test';

test.describe('Public signing page', () => {
  test('invalid token shows user-facing error without internal fields', async ({ page }) => {
    await page.goto('/sign/not-a-real-token-e2e-000000000000');
    await expect(page.locator('body')).toContainText(/לא נמצא|פג|שגיאה|קישור/i, { timeout: 15_000 });
    const html = await page.content();
    expect(html).not.toMatch(/broker_id|hidden_details|service_role/i);
  });
});