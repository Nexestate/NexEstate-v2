import { expect, test } from '@playwright/test';
import {
  anonClient,
  createUser,
  PASSWORD,
  serviceClient,
  suffix,
  LOCAL_ANON,
  LOCAL_URL,
} from './helpers';

async function brokerJwt(email: string) {
  const { data, error } = await anonClient().auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return data.session!.access_token;
}

test.describe.serial('A5 post-signing delivery', () => {
  test('signature persists and property address shows without manual refresh', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-sign-${tag}`);
    const admin = serviceClient();
    const token = `sign-${tag}`;
    const { data: row, error } = await admin
      .from('signing_links')
      .insert({
        broker_id: broker.id,
        token,
        client_name: 'חותם A5',
        client_phone: '0503334444',
        client_email: `signer-${tag}@test.local`,
        recipient_email: `signer-${tag}@test.local`,
        agreement_type: 'exclusive',
        deal_type: 'sale',
        commission_percent: 2,
        property_description: 'דירת בדיקה',
        exact_address: 'רחוב חתימה 9',
        property_address: 'רחוב חתימה 9',
        show_address_before_signing: false,
        hidden_details: JSON.stringify({ wizard_version: 3, agreement_clauses: 'סעיף חתימה' }),
        status: 'pending',
        valid_days: 30,
        expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      })
      .select('id')
      .single();
    expect(error).toBeNull();

    await page.goto(`/sign/${token}`);
    await page.getByRole('textbox', { name: 'שם מלא' }).fill('חותם A5');
    await page.getByRole('textbox', { name: 'טלפון' }).fill('0503334444');
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + 140, box.y + 60, { steps: 12 });
      await page.mouse.up();
    }
    await page.getByRole('button', { name: /חתום ושלח/i }).click();

    await expect(page.getByRole('heading', { name: 'החתימה הושלמה בהצלחה!' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText('רחוב חתימה 9')).toBeVisible({ timeout: 15_000 });

    const { data: signed } = await admin.from('signing_links').select('status, pdf_url, hidden_details').eq('id', row!.id).single();
    expect(signed?.status).toBe('signed');
    expect(signed?.pdf_url).toBeTruthy();
    const hidden = JSON.parse(String(signed?.hidden_details ?? '{}')) as {
      signed_copy_delivery?: { broker?: { status: string }; client?: { status: string } };
    };
    expect(hidden.signed_copy_delivery).toBeTruthy();
  });

  test('duplicate complete-signing does not create a second signature state', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-dup-${tag}`);
    const admin = serviceClient();
    const token = `dup-${tag}`;
    await admin.from('signing_links').insert({
      broker_id: broker.id,
      token,
      client_name: 'חותם כפול',
      client_phone: '0501112222',
      client_email: `dup-${tag}@test.local`,
      recipient_email: `dup-${tag}@test.local`,
      agreement_type: 'exclusive',
      deal_type: 'sale',
      status: 'pending',
      hidden_details: JSON.stringify({ wizard_version: 3 }),
      valid_days: 30,
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });

    const payload = {
      token,
      client_name: 'חותם כפול',
      client_phone: '0501112222',
      client_email: `dup-${tag}@test.local`,
      signature_data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    };

    const post = () =>
      fetch(`${LOCAL_URL}/functions/v1/complete-signing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: LOCAL_ANON },
        body: JSON.stringify(payload),
      });

    const first = await post();
    expect(first.ok).toBe(true);
    const firstBody = (await first.json()) as { success?: boolean; data?: Record<string, unknown> };
    expect(firstBody.success).toBe(true);
    expect(firstBody.data?.hidden_details).toBeUndefined();
    expect(firstBody.data?.signature_data).toBeUndefined();
    expect(JSON.stringify(firstBody.data ?? {})).not.toContain('signed_copy_delivery');
    expect(JSON.stringify(firstBody.data ?? {})).not.toContain('re_secret');
    expect(firstBody.data?.token).toBe(token);
    expect(firstBody.data?.status).toBe('signed');

    const second = await post();
    expect(second.status).toBe(400);

    const { count } = await admin
      .from('signing_links')
      .select('id', { count: 'exact', head: true })
      .eq('token', token);
    expect(count).toBe(1);
  });
});