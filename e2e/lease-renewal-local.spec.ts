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

  test('renewal sent for signing activates only after the tenant signs', async ({ page, browser }, testInfo) => {
    const fixture = await seedLeaseRenewalFixture();
    const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await broker.auth.signInWithPassword({ email: fixture.brokerEmail, password: LOCAL_E2E_PASSWORD });
    const { data: prevBefore } = await broker.from('leases').select('*').eq('id', fixture.previousLeaseId).single();

    await loginLocalBroker(page, fixture.brokerEmail, LOCAL_E2E_PASSWORD);
    await page.goto('/broker/leases');
    await page.getByPlaceholder(/חיפוש/i).fill(fixture.tenantName);
    const row = page.getByRole('row').filter({ hasText: fixture.tenantName });
    await row.getByRole('button', { name: 'חידוש', exact: true }).click();
    const start = new Date();
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    await page.getByLabel(/תאריך התחלה/i).fill(start.toISOString().slice(0, 10));
    await page.getByLabel(/תאריך סיום/i).fill(end.toISOString().slice(0, 10));
    await page.getByLabel(/שכ"ד חודשי/i).fill('5300');
    await page.locator('input[name="renewal-require-signature"]').check();
    await page.getByRole('button', { name: 'צור טיוטה ושלח לחתימה' }).click();
    const urlBox = page.getByTestId('renewal-signing-url');
    await expect(urlBox).toContainText('/sign/', { timeout: 20_000 });
    const signingPath = new URL((await urlBox.textContent())!.trim()).pathname;
    await page.screenshot({ path: testInfo.outputPath('lease-renewal-signing-link.png') });

    const { data: draft } = await broker
      .from('leases')
      .select('id, is_active, requires_signature, agreement_signed_at')
      .eq('renewal_of_lease_id', fixture.previousLeaseId)
      .single();
    expect(draft).toMatchObject({ is_active: false, requires_signature: true, agreement_signed_at: null });
    const { data: prevPending } = await broker.from('leases').select('is_active').eq('id', fixture.previousLeaseId).single();
    expect(prevPending?.is_active).toBe(true);

    const tenantCtx = await browser.newContext({ locale: 'he-IL' });
    const tenantPage = await tenantCtx.newPage();
    await tenantPage.goto(signingPath);
    await expect(tenantPage.getByText('הסכם חידוש שכירות').first()).toBeVisible({ timeout: 20_000 });
    await expect(tenantPage.getByTestId('renewal-terms')).toContainText('5,300.00');
    await tenantPage.getByLabel('טלפון').fill('0501234567');
    const canvas = tenantPage.locator('canvas').first();
    const box = (await canvas.boundingBox())!;
    await tenantPage.mouse.move(box.x + 20, box.y + 20);
    await tenantPage.mouse.down();
    await tenantPage.mouse.move(box.x + 120, box.y + 60, { steps: 8 });
    await tenantPage.mouse.move(box.x + 200, box.y + 30, { steps: 8 });
    await tenantPage.mouse.up();
    await tenantPage.getByRole('button', { name: 'חתום ושלח' }).click();
    await expect(tenantPage.getByText('החתימה הושלמה בהצלחה!')).toBeVisible({ timeout: 30_000 });
    await tenantPage.screenshot({ path: testInfo.outputPath('lease-renewal-signed.png') });
    await tenantCtx.close();

    const { data: signed } = await broker
      .from('leases')
      .select('is_active, agreement_signed_at, monthly_rent')
      .eq('id', draft!.id)
      .single();
    expect(signed?.is_active).toBe(true);
    expect(signed?.agreement_signed_at).not.toBeNull();
    expect(Number(signed?.monthly_rent)).toBe(5300);
    const { data: prevAfter } = await broker.from('leases').select('*').eq('id', fixture.previousLeaseId).single();
    expect(prevAfter?.is_active).toBe(false);
    expect(prevAfter?.agreement_signed_at).toBe(prevBefore?.agreement_signed_at);
    expect(prevAfter?.agreement_document_url).toBe(prevBefore?.agreement_document_url);
    expect(prevAfter?.monthly_rent).toBe(prevBefore?.monthly_rent);
  });
});