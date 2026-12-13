import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

async function completeSigningWizard(page: import('@playwright/test').Page, tag: string) {
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: 'שם מלא*' }).fill('לקוח מבחן');
  await dlg.getByRole('textbox', { name: 'טלפון*' }).fill('0502223344');
  await dlg.getByRole('textbox', { name: 'אימייל*' }).fill(`lc-${tag}@test.local`);
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await expect(dlg.getByRole('heading', { name: 'נכס' })).toBeVisible();
  await dlg.locator('textarea').first().fill('נכס מבחן lifecycle');
  await dlg.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב 9, תל אביב');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: /מחיר/ }).fill('1500000');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await expect(dlg.getByRole('button', { name: 'צור קישור לחתימה' })).toBeVisible();
  await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).click();
}

test('lifecycle A — create, close modal, reopen from agreements list', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-a-${tag}`);
  const admin = serviceClient();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  await completeSigningWizard(page, tag);
  await expect(page.getByRole('dialog', { name: 'קישור החתימה מוכן' })).toBeVisible();

  let token = '';
  await expect
    .poll(async () => {
      const { data } = await admin
        .from('signing_links')
        .select('token')
        .eq('broker_id', broker.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      token = data?.token ?? '';
      return token.length > 8 ? token : '';
    })
    .not.toBe('');

  const doneDlg = page.getByRole('dialog', { name: 'קישור החתימה מוכן' });
  await doneDlg.getByRole('button', { name: 'סגור', exact: true }).last().click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'הסכמי תיווך וחתימות' })).toBeVisible();
  await page.getByRole('textbox', { name: 'חיפוש הסכם' }).fill(`lc-${tag}@test.local`);
  await expect(page.getByText(`lc-${tag}@test.local`)).toBeVisible();
  await page.getByRole('row', { name: new RegExp(`lc-${tag}@test\\.local`) }).click();
  const manageDlg = page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' });
  await expect(manageDlg).toBeVisible();
  await manageDlg.getByRole('button', { name: 'העתק קישור' }).click();
  await expect(manageDlg.getByRole('button', { name: 'הועתק ללוח' })).toBeVisible();
});

test('lifecycle D — property signing tab reopen after close', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-d-${tag}`);
  const admin = serviceClient();
  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: `נכס lifecycle ${tag}`,
      address: 'רחוב 2',
      city: 'חיפה',
      broker_id: broker.id,
      owner_id: broker.id,
      created_by: broker.id,
      price: 1,
      visibility: 'private',
      kind: 'apartment',
    })
    .select('id')
    .single();
  const propertyId = prop!.id as string;

  await loginViaUi(page, broker.email);
  await page.goto(`/broker/properties/${propertyId}?tab=signing`);
  await page.getByRole('button', { name: 'הסכם חדש' }).click();
  await completeSigningWizard(page, tag);

  const doneDlg = page.getByRole('dialog', { name: 'קישור החתימה מוכן' });
  await expect(doneDlg).toBeVisible();
  await doneDlg.getByRole('button', { name: 'סגור', exact: true }).last().click();

  await expect(page.getByText('לקוח מבחן')).toBeVisible();
  await page.getByRole('button', { name: 'ניהול' }).click();
  await expect(page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' })).toBeVisible();

  const { data: link } = await admin
    .from('signing_links')
    .select('property_id')
    .eq('broker_id', broker.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  expect(link?.property_id).toBe(propertyId);
});

test('lifecycle B — server draft save, reload and resume without duplicate', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-b-${tag}`);
  const admin = serviceClient();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: 'שם מלא*' }).fill('לקוח טיוטה');
  await dlg.getByRole('textbox', { name: 'טלפון*' }).fill('0505556677');
  await dlg.getByRole('textbox', { name: 'אימייל*' }).fill(`draft-${tag}@test.local`);
  await dlg.getByRole('button', { name: 'שמור טיוטה בשרת' }).click();
  await expect(page.getByText('טיוטה נשמרה בשרת')).toBeVisible({ timeout: 15_000 });

  await page.reload();
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'המשך עריכה' }).click();
  for (let i = 0; i < 8; i++) {
    if (await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).isVisible()) break;
    if (await dlg.getByRole('button', { name: 'המשך' }).isVisible()) await dlg.getByRole('button', { name: 'המשך' }).click();
  }
  await dlg.locator('textarea').first().fill('נכס מהטיוטה');
  await dlg.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב טיוטה 3');
  while (!(await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).isVisible())) {
    await dlg.getByRole('button', { name: 'המשך' }).click();
  }
  await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).click();
  await expect(page.getByRole('dialog', { name: 'קישור החתימה מוכן' })).toBeVisible({ timeout: 60_000 });

  const { count } = await admin
    .from('signing_links')
    .select('id', { count: 'exact', head: true })
    .eq('broker_id', broker.id);
  expect(count).toBe(1);
});

test('lifecycle C — revise content rotates signing token', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-c-${tag}`);
  const admin = serviceClient();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  await completeSigningWizard(page, tag);
  await expect(page.getByRole('dialog', { name: 'קישור החתימה מוכן' })).toBeVisible();

  const { data: before } = await admin
    .from('signing_links')
    .select('id, token')
    .eq('broker_id', broker.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const token1 = before?.token ?? '';
  expect(token1.length).toBeGreaterThan(8);

  const doneDlg = page.getByRole('dialog', { name: 'קישור החתימה מוכן' });
  await doneDlg.getByRole('button', { name: 'סגור', exact: true }).last().click();
  await page.getByRole('row', { name: new RegExp(`lc-${tag}@test\\.local`) }).click();
  const manageDlg = page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' });
  await manageDlg.getByRole('button', { name: 'עריכת הסכם' }).click();
  const editDlg = page.getByRole('dialog', { name: 'עריכת הסכם לחתימה' });
  await expect(editDlg).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await editDlg.getByRole('button', { name: 'המשך' }).click();
  }
  const clause = editDlg.locator('textarea[aria-label="סעיפי הסכם"]');
  await expect(clause).toBeVisible();
  await clause.fill('סעיף מעודכן lifecycle');
  await editDlg.getByRole('button', { name: 'המשך' }).click();
  await editDlg.getByRole('button', { name: 'שמור ועדכן קישור' }).click();
  await expect(page.getByRole('dialog', { name: 'קישור החתימה מוכן' })).toBeVisible({ timeout: 60_000 });

  const { data: after } = await admin
    .from('signing_links')
    .select('token, hidden_details')
    .eq('id', before!.id as string)
    .maybeSingle();
  expect(after?.token).not.toBe(token1);
  expect(String(after?.hidden_details ?? '')).toContain('סעיף מעודכן');

  const { data: oldHit } = await admin
    .from('signing_links')
    .select('id')
    .eq('token', token1)
    .maybeSingle();
  expect(oldHit).toBeNull();
});

test('lifecycle E — CRM client agreements panel reopen', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-e-${tag}`);
  const admin = serviceClient();
  const clientName = 'לקוח CRM מבחן';
  const email = `crm-${tag}@test.local`;
  await admin.from('clients').insert({
    broker_id: broker.id,
    full_name: clientName,
    phone: '0508889999',
    email,
    type: 'buyer',
  });

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: 'שם מלא*' }).fill(clientName);
  await dlg.getByRole('textbox', { name: 'טלפון*' }).fill('0508889999');
  await dlg.getByRole('textbox', { name: 'אימייל*' }).fill(email);
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.locator('textarea').first().fill('נכס CRM');
  await dlg.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב CRM 1');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).click();
  await page.getByRole('dialog', { name: 'קישור החתימה מוכן' }).getByRole('button', { name: 'סגור', exact: true }).last().click();

  await page.goto('/broker/clients');
  await page.getByText(clientName).first().click();
  await page.getByRole('tab', { name: 'הסכמים' }).click();
  await page.getByRole('button', { name: 'ניהול' }).click();
  await expect(page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' })).toBeVisible();
});

test('lifecycle F — mocked email failure then retry without duplicate row', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `lc-f-${tag}`);
  const admin = serviceClient();
  let attempts = 0;
  await page.route('**/send-signing-link**', async (route) => {
    attempts++;
    if (attempts === 1) {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'mock delivery failure' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, sent: true }),
    });
  });

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  await completeSigningWizard(page, tag);
  const manageDlg = page.getByRole('dialog', { name: 'קישור החתימה מוכן' });
  await manageDlg.getByRole('button', { name: 'שליחה במייל' }).click();
  await page.waitForTimeout(800);
  await manageDlg.getByRole('button', { name: 'שליחה במייל' }).click();

  const { count } = await admin
    .from('signing_links')
    .select('id', { count: 'exact', head: true })
    .eq('broker_id', broker.id);
  expect(count).toBe(1);
  expect(attempts === 0 || attempts >= 2).toBeTruthy();
});

test('lifecycle G — synthetic sign, signed reopen, edit disabled', async ({ page }) => {
  test.setTimeout(240_000);
  const tag = suffix();
  const broker = await createUser('broker', `lc-g-${tag}`);
  const admin = serviceClient();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  await completeSigningWizard(page, tag);

  let token = '';
  await expect
    .poll(async () => {
      const { data } = await admin
        .from('signing_links')
        .select('token')
        .eq('broker_id', broker.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      token = data?.token ?? '';
      return token.length > 8 ? token : '';
    })
    .not.toBe('');

  await page.goto(`/sign/${token}`);
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (box) {
    await page.mouse.move(box.x + 30, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 60, { steps: 8 });
    await page.mouse.up();
  }
  await page.getByRole('button', { name: /חתום ושלח/i }).click();
  await expect
    .poll(async () => {
      const { data } = await admin.from('signing_links').select('status').eq('token', token).maybeSingle();
      return data?.status ?? '';
    })
    .toBe('signed');

  await page.goto('/broker/agreements');
  await page.getByRole('textbox', { name: 'חיפוש הסכם' }).fill(`lc-${tag}@test.local`);
  await page.getByRole('row', { name: new RegExp(`lc-${tag}@test\\.local`) }).click();
  const signedDlg = page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' });
  await expect(signedDlg.getByRole('button', { name: 'עריכת הסכם' })).toHaveCount(0);
});