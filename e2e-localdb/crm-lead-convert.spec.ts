import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('CRM lead conversion', () => {
  test('converts lead to new client (UI→DB)', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', tag);
    const admin = serviceClient();

    const { data: lead, error: leadErr } = await admin
      .from('leads')
      .insert({
        broker_id: broker.id,
        full_name: `ליד ${tag}`,
        phone: `050${tag.slice(0, 7)}`,
        status: 'new',
        source: 'e2e',
      })
      .select('id')
      .single();
    expect(leadErr).toBeNull();
    expect(lead?.id).toBeTruthy();

    await loginViaUi(page, broker.email);
    await page.goto('/broker/leads');
    await page.getByText(`ליד ${tag}`).first().click();
    await page.getByRole('button', { name: 'המר ללקוח' }).click();

    await expect(page.getByRole('heading', { name: 'פרטי לקוח' })).toBeVisible({ timeout: 15_000 });

    const { data: leadRow } = await admin
      .from('leads')
      .select('converted_client_id, status')
      .eq('id', lead!.id)
      .single();
    expect(leadRow?.status).toBe('won');
    expect(leadRow?.converted_client_id).toBeTruthy();

    const { data: clientRow } = await admin
      .from('clients')
      .select('id, full_name')
      .eq('id', leadRow!.converted_client_id!)
      .single();
    expect(clientRow?.full_name).toContain(tag);
  });
});