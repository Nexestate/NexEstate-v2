import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { registerAndLoginLocalBroker } from './helpers/localSupabaseAuth';

const runLocal =
  process.env.LOCAL_E2E_SUPABASE === '1' &&
  process.env.VITE_ENABLE_LEASE_RENEWAL === 'true' &&
  process.env.VITE_USE_RENEW_LEASE_RPC === 'true';

test.describe('Lease renewal (Supabase Local UI)', () => {
  test.skip(!runLocal, 'Requires LOCAL_E2E_SUPABASE=1 and renewal RPC env flags');

  test('leases page loads renewal entry point', async ({ page }, testInfo) => {
    const email = `renew-ui-${randomBytes(4).toString('hex')}@test.local`;
    await registerAndLoginLocalBroker(page, email);
    await page.goto('/broker/leases');
    await expect(page.getByRole('heading', { name: /חוזים/i })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: testInfo.outputPath('leases-local.png'), fullPage: true });
  });
});
