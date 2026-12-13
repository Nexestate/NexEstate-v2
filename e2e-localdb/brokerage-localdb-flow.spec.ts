import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('Brokerage (local DB)', () => {
  test('signing link → preview PDF → synthetic sign (no duplicate rows)', async ({ page }) => {
    const broker = await createUser('broker', `brk-pw8-${suffix()}`);
    const tag = suffix();
    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await expect(page.getByRole('heading', { name: /הסכמי תיווך וחתימות/ })).toBeVisible({ timeout: 15_000 });

    const admin = serviceClient();
    const token = `pw8-${tag}`;
    const { data: link, error: insErr } = await admin
      .from('signing_links')
      .insert({
        broker_id: broker.id,
        token,
        client_name: 'לקוח סינתטי',
        client_phone: '0500000000',
        deal_type: 'sale',
        agreement_type: 'exclusive',
        property_description: 'דירת בדיקה',
        exact_address: 'רחוב בדיקה 1',
        price: 1_500_000,
        commission_percent: 2,
        hidden_details: JSON.stringify({ vat_mode: 'excluding', wizard_version: 2 }),
        status: 'pending',
      })
      .select('id')
      .single();
    expect(insErr).toBeNull();
    expect(link?.id).toBeTruthy();

    const { data: pdfBody, error: pdfErr } = await broker.client.functions.invoke('generate-agreement-pdf', {
      body: { signingLinkId: link!.id, mode: 'preview', forceRegenerate: true },
    });
    expect(pdfErr).toBeNull();
    expect(pdfBody?.pdfUrl ?? pdfBody?.pdf_url).toBeTruthy();

    const { count } = await admin
      .from('signing_links')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id);
    expect(count).toBe(1);

    const { error: signErr } = await admin
      .from('signing_links')
      .update({
        status: 'signed',
        signed_at: new Date().toISOString(),
        signature_data: { image: 'data:image/png;base64,iVBORw0KGgo=' },
      })
      .eq('id', link!.id);
    expect(signErr).toBeNull();

    await admin.from('signing_links').delete().eq('id', link!.id);
  });
});