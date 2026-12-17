import { expect, test } from '@playwright/test';
import { anonClient, createUser, loginViaUi, promoteLocalAdmin, suffix } from './helpers';

test.describe('Public site inquiries', () => {
  test('RPC: attribution, dedup, admin-only, broker denied', async () => {
    const tag = suffix();
    const email = `pub-inq-${tag}@test.local`;
    const source = `/contact?type=demo&from=e2e-${tag}`;

    const { data: id1, error } = await anonClient().rpc('submit_public_site_inquiry', {
      p_inquiry_type: 'demo',
      p_full_name: 'מבקר בדיקה',
      p_email: email,
      p_phone: '0501234567',
      p_subject: `הדגמה ${tag}`,
      p_message: 'בדיקה מקומית',
      p_source_path: source,
      p_website_trap: '',
    });
    expect(error).toBeNull();

    const { data: id2 } = await anonClient().rpc('submit_public_site_inquiry', {
      p_inquiry_type: 'demo',
      p_full_name: 'מבקר בדיקה',
      p_email: email,
      p_phone: '0501234567',
      p_subject: `הדגמה ${tag}`,
      p_message: 'שוב',
      p_source_path: source,
      p_website_trap: '',
    });
    expect(id2).toBe(id1);

    const adminUser = await createUser('broker', `adm-inq-${tag}`);
    promoteLocalAdmin(adminUser.id);
    const { data: rows } = await adminUser.client.rpc('admin_list_public_site_inquiries', { p_limit: 50 });
    const row = (rows ?? []).find((r: { email: string }) => r.email === email);
    expect(row?.source_path).toBe(source);
    expect(row?.inquiry_type).toBe('demo');

    const broker = await createUser('broker', `brk-inq-${tag}`);
    const denied = await broker.client.rpc('admin_list_public_site_inquiries', { p_limit: 10 });
    expect(denied.error).not.toBeNull();

    const spam = await anonClient().rpc('submit_public_site_inquiry', {
      p_inquiry_type: 'demo',
      p_full_name: 'בוט',
      p_email: `bot-${tag}@test.local`,
      p_subject: 'spam',
      p_source_path: '/',
      p_website_trap: 'http://spam.example',
    });
    expect(spam.error).not.toBeNull();
  });

  test('UI form: validation, success, mobile width', async ({ page }) => {
    const tag = suffix();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/contact?type=broker');
    await expect(page.getByRole('heading', { name: 'צור קשר' })).toBeVisible();

    await page.getByRole('button', { name: 'שליחת פנייה' }).click();
    const nameInput = page.getByLabel('שם מלא');
    expect(await nameInput.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);

    await nameInput.fill(`UI ${tag}`);
    await page.getByLabel('דוא״ל').fill(`ui-${tag}@test.local`);
    await page.getByRole('textbox', { name: 'נושא' }).fill(`broker ${tag}`);
    await page.getByRole('button', { name: 'שליחת פנייה' }).click();
    await expect(page.getByRole('status')).toContainText(/הפנייה (התקבלה|נשמרה)/, { timeout: 15_000 });
  });

  test('admin support page lists public inquiry', async ({ page }) => {
    const tag = suffix();
    const email = `adm-ui-${tag}@test.local`;
    await anonClient().rpc('submit_public_site_inquiry', {
      p_inquiry_type: 'partnership',
      p_full_name: 'שותף',
      p_email: email,
      p_subject: `Partner ${tag}`,
      p_source_path: '/contact?type=partnership',
      p_website_trap: '',
    });

    const admin = await createUser('broker', `adm-ui-${tag}`);
    promoteLocalAdmin(admin.id);
    await loginViaUi(page, admin.email);
    await page.goto('/admin/support');
    await expect(page.getByText('פניות מהאתר הציבורי')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('cell', { name: email })).toBeVisible();
  });
});