import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

async function completeSigningWizard(page: import('@playwright/test').Page, tag: string) {
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('textbox', { name: 'שם מלא*' }).fill('לקוח מובייל');
  await page.getByRole('textbox', { name: 'טלפון*' }).fill('0501112233');
  await page.getByRole('textbox', { name: 'אימייל*' }).fill(`mob-${tag}@test.local`);
  await page.getByRole('button', { name: 'המשך' }).click();

  await page.locator('textarea').first().fill('נכס בדיקה מובייל');
  await page.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב 1, חיפה');
  await page.getByRole('button', { name: 'המשך' }).click();

  await page.getByRole('textbox', { name: /מחיר/ }).fill('1500000');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByRole('button', { name: 'צור קישור לחתימה' })).toBeVisible();
  await page.getByRole('button', { name: 'צור קישור לחתימה' }).click();
}

test('mobile signing — single CTA, wizard, synthetic link creation', async ({ page }, testInfo) => {
  const tag = suffix();
  const broker = await createUser('broker', `sign-mob-${tag}`);
  const admin = serviceClient();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');

  const newLinkButtons = page.getByRole('button', { name: 'קישור חדש' });
  await expect(newLinkButtons).toHaveCount(1);

  await newLinkButtons.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('סוג עסקה').first()).toBeVisible();

  await completeSigningWizard(page, tag);

  let token = '';
  await expect
    .poll(
      async () => {
        const { data: row } = await admin
          .from('signing_links')
          .select('token, hidden_details')
          .eq('broker_id', broker.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const t = row?.token ?? '';
        const isDraft = String(row?.hidden_details ?? '').includes('isBrokerageDraft');
        return !isDraft && t && !t.startsWith('draft-') ? t : '';
      },
      { timeout: 90_000 },
    )
    .not.toBe('');

  const { data: row } = await admin
    .from('signing_links')
    .select('token')
    .eq('broker_id', broker.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  token = row?.token ?? '';
  expect(token.length).toBeGreaterThan(8);
  const { data: meta } = await admin
    .from('signing_links')
    .select('hidden_details')
    .eq('token', token)
    .maybeSingle();
  const hidden = JSON.parse(String(meta?.hidden_details ?? '{}')) as { agreement_clauses?: string; wizard_version?: number };
  expect(hidden.wizard_version).toBe(3);
  expect(String(hidden.agreement_clauses ?? '').length).toBeGreaterThan(10);
  await expect(page.getByRole('dialog', { name: 'קישור החתימה מוכן' }).getByRole('button', { name: 'העתק' })).toBeVisible();

  await page.screenshot({
    path: testInfo.outputPath(`signing-success-${testInfo.project.name}.png`),
    fullPage: true,
  });
});