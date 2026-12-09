import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { loginLocalBroker } from './helpers/localSupabaseAuth';
import { LOCAL_E2E_PASSWORD, seedLeaseRenewalFixture } from './helpers/seedLeaseRenewalFixture';

const runLocal =
  process.env.LOCAL_E2E_SUPABASE === '1' &&
  process.env.VITE_ENABLE_LEASE_RENEWAL === 'true' &&
  process.env.VITE_USE_RENEW_LEASE_RPC === 'true';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

test.describe('Lease renewal (Supabase Local UI)', () => {
  test.skip(!runLocal, 'Requires LOCAL_E2E_SUPABASE=1 and renewal RPC env flags on webServer');

  test('UI renewal creates new lease and closes previous', async ({ page }, testInfo) => {
    const fixture = await seedLeaseRenewalFixture();
    await loginLocalBroker(page, fixture.brokerEmail, LOCAL_E2E_PASSWORD);
    await page.goto('/broker/leases');
    await expect(page.getByRole('heading', { name: /חוזים/i })).toBeVisible({ timeout: 20_000 });
    await page.getByPlaceholder(/חיפוש/i).fill(fixture.tenantName);
    const row = page.getByRole('row').filter({ hasText: fixture.tenantName });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.getByRole('button', { name: 'חידוש', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'חידוש חוזה שכירות' })).toBeVisible({ timeout: 15_000 });

    const start = new Date();
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    await page.getByLabel(/תאריך התחלה/i).fill(start.toISOString().slice(0, 10));
    await page.getByLabel(/תאריך סיום/i).fill(end.toISOString().slice(0, 10));
    await page.getByLabel(/שכ"ד חודשי/i).fill('5100');
    await page.getByRole('button', { name: 'צור חוזה חידוש' }).click();

    await expect(page.getByText('חוזה חידוש נוצר')).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: testInfo.outputPath('lease-renewal-ui-success.png'), fullPage: true });

    const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await broker.auth.signInWithPassword({ email: fixture.brokerEmail, password: LOCAL_E2E_PASSWORD });
    const { data: prev } = await broker.from('leases').select('is_active').eq('id', fixture.previousLeaseId).single();
    const { data: rows } = await broker
      .from('leases')
      .select('id, is_active, monthly_rent, renewal_of_lease_id')
      .eq('renewal_of_lease_id', fixture.previousLeaseId);
    expect(prev?.is_active).toBe(false);
    expect(rows?.length).toBe(1);
    expect(rows?.[0]?.is_active).toBe(true);
    expect(Number(rows?.[0]?.monthly_rent)).toBe(5100);
  });
});