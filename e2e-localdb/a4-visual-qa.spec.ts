import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import { evidencePath } from './evidence';

const WIDTHS = [320, 360, 390, 430, 768, 1280] as const;
const OUT = evidencePath('a4', 'signing-money');

async function seedAgreement(brokerId: string, tag: string) {
  const admin = serviceClient();
  const token = `vis-${tag}-${Date.now().toString(36).slice(0, 8)}`;
  await admin.from('signing_links').insert({
    broker_id: brokerId,
    token,
    client_name: 'לקוח ויזואלי',
    client_phone: '0503332211',
    recipient_email: `vis-${tag}@test.local`,
    client_email: `vis-${tag}@test.local`,
    agreement_type: 'exclusive',
    deal_type: 'sale',
    commission_percent: 2,
    property_description: 'דירת הדגמה',
    exact_address: 'רחוב ויזואלי 5',
    property_address: 'רחוב ויזואלי 5',
    hidden_details: JSON.stringify({ wizard_version: 3, agreement_clauses: 'סעיף 1.' }),
    status: 'pending',
    valid_days: 30,
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });
  return token;
}

test.describe('A4 visual QA — signing & money', () => {
  test.setTimeout(300_000);

  test('agreements list and wizard completion @ desktop', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vis-wiz-${tag}`);
    await seedAgreement(broker.id, `list-${tag}`);
    await loginViaUi(page, broker.email);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/broker/agreements');
    await expect(page.getByRole('heading', { name: 'הסכמי תיווך וחתימות' })).toBeVisible();
    await expect(page.getByRole('row', { name: /לקוח ויזואלי/ })).toBeVisible();
    await page.screenshot({ path: `${OUT}/agreements-list-1280.png`, fullPage: true });
    await page.getByRole('button', { name: 'קישור חדש' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: 'המשך' }).click();
    await page.screenshot({ path: `${OUT}/wizard-step-client-1280.png`, fullPage: true });
  });

  for (const width of WIDTHS) {
    test(`signing manage @ ${width}px`, async ({ page }) => {
      const tag = suffix();
      const broker = await createUser('broker', `vis-${width}-${tag}`);
      await seedAgreement(broker.id, tag);
      await loginViaUi(page, broker.email);
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });

      await page.goto('/broker/agreements');
      await page.getByRole('textbox', { name: 'חיפוש הסכם' }).fill(`vis-${tag}@test.local`);
      await page.getByRole('row', { name: /לקוח ויזואלי|vis-/ }).first().click();
      await expect(page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' })).toBeVisible();
      await page.screenshot({ path: `${OUT}/manage-${width}.png`, fullPage: true });

      await page.getByRole('dialog').getByRole('button', { name: 'העתק קישור' }).click();
      await page.screenshot({ path: `${OUT}/manage-copied-${width}.png`, fullPage: true });
    });
  }

  test('money inputs on calculator and client form', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/calculator');
    const priceInput = page.getByRole('textbox').first();
    await priceInput.click();
    await priceInput.fill('');
    await priceInput.pressSequentially('2500000');
    await expect(priceInput).toHaveValue(/2,500,000/);
    await page.screenshot({ path: `${OUT}/calculator-390.png`, fullPage: true });
  });

  test('public signing page layout @ 390px', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vis-pub-${tag}`);
    const token = await seedAgreement(broker.id, tag);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/sign/${token}`);
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${OUT}/public-sign-390.png`, fullPage: true });
  });
});