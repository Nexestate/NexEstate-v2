import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import { parseManagedMeta } from '../src/lib/managedPropertyMeta';

test.describe('Managed property wizard UI → DB', () => {
  test('creates private managed property, persists meta, partial access grant', async ({ page }) => {
    const tag = suffix();
    const { email, id: brokerId } = await createUser('broker', tag);
    const admin = serviceClient();

    await loginViaUi(page, email);
    await page.goto('/broker/properties');
    await page.getByRole('button', { name: 'נכס חדש' }).first().click();
    await expect(page.getByRole('heading', { name: 'הוספת נכס מנוהל' })).toBeVisible();

    const title = `אשף QA ${tag}`;
    await page.getByLabel('שם הנכס *').fill(title);
    await page.getByLabel('עיר *').fill('רמת גן');
    await page.getByLabel('כתובת').fill('הרצל 9');
    await page.getByRole('button', { name: 'המשך' }).click();

    await page.getByLabel('יחידות מתוכננות').fill('4');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();

    await page.locator('input[name="managed-estimated-value"]').fill('2500000');
    await page.locator('input[name="managed-expected-monthly-rent"]').fill('18000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'יצירת נכס מנוהל' }).click();

    await page.waitForURL(/\/broker\/properties\/[a-f0-9-]+\?tab=units/, { timeout: 20_000 });
    const propertyId = page.url().match(/properties\/([a-f0-9-]+)/)?.[1];
    expect(propertyId).toBeTruthy();

    const { data: row } = await admin.from('properties').select('*').eq('id', propertyId!).single();
    expect(row?.title).toBe(title);
    expect(row?.visibility).toBe('private');
    expect(row?.featured).toBe(false);
    const meta = parseManagedMeta(row?.description as string);
    expect(meta?.expectedMonthlyRent).toBe(18000);
    expect(meta?.marketingStatus).toBe('none');

    const partner = await createUser('broker', `acc-${tag}`);
    const { error: invErr } = await admin.from('pending_invites').insert({
      property_id: propertyId!,
      invited_by: brokerId,
      email: partner.email,
      permission_level: 'view',
      status: 'pending',
      intended_role: 'partner',
    });
    expect(invErr).toBeNull();

    await page.goto(`/broker/properties/${propertyId}?tab=overview`);
    await page.getByRole('button', { name: 'עריכה' }).click();
    await expect(page.getByText('עריכת נכס מנוהל')).toBeVisible();
    await page.getByLabel('שם הנכס *').fill(`${title} עודכן`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'שמירת שינויים' }).click();
    await expect(page.getByText('עריכת נכס מנוהל')).not.toBeVisible({ timeout: 15_000 });
    const { data: updated } = await admin.from('properties').select('title').eq('id', propertyId!).single();
    expect(updated?.title).toContain('עודכן');
  });
});