import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const WIDTHS = [320, 360, 390, 430, 768, 1280] as const;

async function seedPendingLink(brokerId: string, tag: string) {
  const admin = serviceClient();
  const token = `vis-${tag}`;
  await admin.from('signing_links').insert({
    broker_id: brokerId,
    token,
    client_name: 'לקוח ויזואלי',
    client_phone: '0509998877',
    client_email: `vis-${tag}@test.local`,
    recipient_email: `vis-${tag}@test.local`,
    agreement_type: 'exclusive',
    deal_type: 'sale',
    commission_percent: 2,
    property_description: 'דירה ויזואלית',
    exact_address: 'רחוב ויזואלי 1',
    property_address: 'רחוב ויזואלי 1',
    document_title: `הסכם ויזואלי ${tag}`,
    status: 'pending',
    hidden_details: JSON.stringify({ wizard_version: 3 }),
    valid_days: 30,
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });
  return token;
}

test('A5 visual QA — agreements manage URL/copy and modal nav', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `a5-vis-${tag}`);
  await seedPendingLink(broker.id, tag);
  await loginViaUi(page, broker.email);

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'ניהול הסכם' }).first().click();
    const dlg = page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'העתק' })).toBeVisible();
    await page.screenshot({
      path: `docs/screenshots/a5/signing/manage-${width}.png`,
      fullPage: true,
    });
    await dlg.getByRole('button', { name: 'סגור', exact: true }).first().click();
    await expect(dlg).toBeHidden();
    if (width < 1024) {
      await expect(page.getByRole('button', { name: 'עוד' })).toBeVisible();
    }
  }
});