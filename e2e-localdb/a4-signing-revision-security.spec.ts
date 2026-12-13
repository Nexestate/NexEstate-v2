import { expect, test } from '@playwright/test';
import {
  completeSigningWizard,
  createUser,
  loginViaUi,
  serviceClient,
  suffix,
  LOCAL_URL,
  LOCAL_ANON,
} from './helpers';

test.use({ trace: 'off' });

async function createFinalizedLink(brokerId: string, tag: string) {
  const admin = serviceClient();
  const token = `syn-${tag}-${Date.now().toString(36).slice(0, 8)}`;
  const hidden = JSON.stringify({
    wizard_version: 3,
    agreement_clauses: 'סעיף בדיקת אבטחה',
    vat_mode: 'including',
    commission_rent_months: '1',
  });
  const { data, error } = await admin
    .from('signing_links')
    .insert({
      broker_id: brokerId,
      token,
      client_name: 'לקוח אבטחה',
      client_phone: '0501112233',
      recipient_email: `sec-${tag}@test.local`,
      client_email: `sec-${tag}@test.local`,
      agreement_type: 'exclusive',
      deal_type: 'sale',
      commission_percent: 2,
      property_description: 'נכס אבטחה',
      exact_address: 'רחוב 1',
      property_address: 'רחוב 1',
      hidden_details: hidden,
      status: 'pending',
      valid_days: 30,
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    })
    .select('id, token')
    .single();
  if (error) throw error;
  return data!;
}

test.describe('A4 signing revision security', () => {
  test('superseded token is not queryable and public lookup fails', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `sec-rev-${tag}`);
    const admin = serviceClient();
    const row = await createFinalizedLink(broker.id, tag);
    const prior = row.token as string;
    const newToken = `rot-${tag}-${Date.now().toString(36).slice(0, 8)}`;
    const hidden = JSON.stringify({
      wizard_version: 3,
      agreement_clauses: 'סעיף מעודכן',
      superseded_tokens: [prior],
      content_revision: 2,
    });
    const { error: upErr } = await admin
      .from('signing_links')
      .update({ token: newToken, hidden_details: hidden, pdf_url: null, status: 'pending' })
      .eq('id', row.id)
      .eq('broker_id', broker.id);
    expect(upErr).toBeNull();

    const { data: oldRow } = await admin.from('signing_links').select('id').eq('token', prior).maybeSingle();
    expect(oldRow).toBeNull();

    const publicRes = await fetch(`${LOCAL_URL}/functions/v1/get-signing-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LOCAL_ANON}` },
      body: JSON.stringify({ token: prior }),
    });
    expect(publicRes.ok).toBe(false);
  });

  test('stranger broker cannot read or update another signing link', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `sec-iso-${tag}`);
    const stranger = await createUser('broker', `sec-str-${tag}`);
    const row = await createFinalizedLink(broker.id, tag);
    const { data: leaked } = await stranger.client.from('signing_links').select('id').eq('id', row.id);
    expect(leaked ?? []).toEqual([]);

    const { count } = await stranger.client
      .from('signing_links')
      .update({ client_name: 'פריצה' }, { count: 'exact' })
      .eq('id', row.id);
    expect(count ?? 0).toBe(0);

    const { data: still } = await serviceClient()
      .from('signing_links')
      .select('client_name')
      .eq('id', row.id)
      .single();
    expect(still?.client_name).toBe('לקוח אבטחה');
  });

  test('signed agreement cannot be updated via broker API', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `sec-signed-${tag}`);
    const admin = serviceClient();
    const row = await createFinalizedLink(broker.id, tag);
    await admin
      .from('signing_links')
      .update({ status: 'signed', signed_at: new Date().toISOString() })
      .eq('id', row.id);

    const { count, error } = await broker.client
      .from('signing_links')
      .update({ client_name: 'פריצה' }, { count: 'exact' })
      .eq('id', row.id);
    expect(count ?? 0).toBe(0);
    if (error) expect(error.code).toMatch(/42501|PGRST/);

    const { data: still } = await admin.from('signing_links').select('client_name').eq('id', row.id).single();
    expect(still?.client_name).toBe('לקוח אבטחה');
  });

  test('email send route mock — intercept path and no duplicate rows', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `sec-mail-${tag}`);
    const admin = serviceClient();
    let hits = 0;
    let permitSuccess = false;
    await page.route('**/send-signing-link**', async (route) => {
      hits++;
      if (!permitSuccess) {
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: 'mock intercept failure',
            code: 'EMAIL_PROVIDER',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    });

    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'קישור חדש' }).click();
    await completeSigningWizard(page, `mail-${tag}`);
    const done = page.getByRole('dialog', { name: 'קישור החתימה מוכן' });
    await expect(done).toBeVisible();
    await done.getByRole('button', { name: 'שליחה במייל' }).click();
    await expect.poll(() => hits, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    await expect(done.getByText(/mock intercept|נכשל|שליחת המייל/)).toBeVisible({
      timeout: 15_000,
    });
    permitSuccess = true;
    await done.getByRole('button', { name: 'שליחה במייל' }).click();
    await expect.poll(() => hits, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);

    const { count } = await admin
      .from('signing_links')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id);
    expect(count).toBe(1);
  });
});