import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { registerAndLoginLocalBroker } from './helpers/localSupabaseAuth';

const runLocal = process.env.LOCAL_E2E_SUPABASE === '1';

test.describe('Documents vault (Supabase Local)', () => {
  test.skip(!runLocal, 'Set LOCAL_E2E_SUPABASE=1 and apply PR #37 migration');

  test('vault page loads for authenticated broker', async ({ page }, testInfo) => {
    const email = `vault-e2e-${randomBytes(4).toString('hex')}@test.local`;
    await registerAndLoginLocalBroker(page, email);
    await page.goto('/broker/documents');
    await expect(page.getByRole('heading', { name: 'כספת מסמכים' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: testInfo.outputPath('documents-vault-local.png'), fullPage: true });
  });
});