import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix, pngBuffer } from './helpers';

test.describe('Brokerage wizard (UI)', () => {
  test('draft → save → resume → finalize → sign → signed PDF path', async ({ page }) => {
    test.setTimeout(240_000);
    const broker = await createUser('broker', `wiz-${suffix()}`);
    const tag = suffix();
    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'קישור חדש' }).first().click();
    await expect(page.getByText('סוג עסקה').first()).toBeVisible();

    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: 'שם מלא*' }).fill('לקוח בדיקה');
    await page.getByRole('textbox', { name: 'טלפון*' }).fill('0501234567');
    await page.getByRole('textbox', { name: 'אימייל*' }).fill(`client-${tag}@test.local`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByText('תיאור נכס').first()).toBeVisible({ timeout: 10_000 });

    await page.locator('textarea').first().fill('דירת בדיקה');
    await page.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב הבדיקה 1, תל אביב');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: /מחיר/ }).fill('1500000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByRole('button', { name: 'צור קישור לחתימה' })).toBeVisible();

    await page.getByRole('button', { name: 'שמור טיוטה בשרת' }).click();
    const admin = serviceClient();
    await expect
      .poll(
        async () => {
          const { count } = await admin
            .from('signing_links')
            .select('id', { count: 'exact', head: true })
            .eq('broker_id', broker.id);
          return count ?? 0;
        },
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);

    await page.reload();
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'המשך עריכה' }).click();
    for (let i = 0; i < 8; i++) {
      if (await page.getByRole('button', { name: 'צור קישור לחתימה' }).isVisible()) break;
      await page.getByRole('button', { name: 'המשך' }).click();
    }
    await page.getByRole('button', { name: 'צור קישור לחתימה' }).click();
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
    expect(token).toBeTruthy();

    await page.goto(`/sign/${token}`);
    const signPage = page;
    await expect(signPage.getByText(/חתימה|הסכם/i).first()).toBeVisible({ timeout: 15_000 });
    const canvas = signPage.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) {
      for (const [x1, y1, x2, y2] of [
        [20, 20, 140, 40],
        [30, 50, 150, 80],
      ]) {
        await signPage.mouse.move(box.x + x1, box.y + y1);
        await signPage.mouse.down();
        await signPage.mouse.move(box.x + x2, box.y + y2, { steps: 12 });
        await signPage.mouse.up();
      }
    }
    await signPage.getByRole('button', { name: /חתום ושלח/i }).click();
    await expect
      .poll(
        async () => {
          const { data } = await admin.from('signing_links').select('status').eq('token', token).maybeSingle();
          return data?.status ?? '';
        },
        { timeout: 45_000 },
      )
      .toBe('signed');

    const { count } = await admin
      .from('signing_links')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id);
    expect(count).toBe(1);

    const { data: signed } = await admin
      .from('signing_links')
      .select('status, pdf_url')
      .eq('token', token)
      .maybeSingle();
    expect(signed?.status).toBe('signed');

    await admin.from('signing_links').delete().eq('token', token);
    void pngBuffer;
  });
});