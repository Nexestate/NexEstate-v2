import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test('documents — global vault filter + mobile more menu links', async ({ page }) => {
  const broker = await createUser('broker', `doc-${suffix()}`);
  const admin = serviceClient();
  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: `נכס מסמכים ${suffix()}`,
      address: '1',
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

  await loginViaUi(page, broker.email);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/broker/documents');
  await page.getByRole('button', { name: 'מסמכים חסרים בלבד' }).click();
  await expect(page.getByText('רק שוכרים עם מסמכים חסרים')).toBeVisible();
  await page.getByRole('button', { name: 'נקה סינון' }).click();

  await page.getByRole('button', { name: 'עוד' }).click();
  await expect(page.getByRole('link', { name: 'מסמכים' })).toBeVisible();

  await page.goto(`/broker/properties/${prop!.id}?tab=documents`);
  await page.getByRole('button', { name: 'עוד' }).click();
  await expect(page.getByRole('link', { name: 'מסמכי נכס (נוכחי)' })).toBeVisible();
});