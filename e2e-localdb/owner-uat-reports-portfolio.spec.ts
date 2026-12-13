import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test('reports — portfolio default, single-property drill-down and return', async ({ page }) => {
  const broker = await createUser('broker', `rpt-${suffix()}`);
  const admin = serviceClient();
  const tag = suffix();
  const { data: p1 } = await admin
    .from('properties')
    .insert({
      title: `דוח א ${tag}`,
      address: 'א 1',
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
  const { data: p2 } = await admin
    .from('properties')
    .insert({
      title: `דוח ב ${tag}`,
      address: 'ב 2',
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
  expect(p1?.id && p2?.id).toBeTruthy();

  await loginViaUi(page, broker.email);
  await page.goto('/broker/reports');
  await expect(page.getByLabel('סינון נכס')).toHaveValue('');
  await expect(page.getByLabel('סינון נכס')).toContainText('כל הנכסים המנוהלים');

  await expect(page.getByLabel('סינון נכס').locator('option')).toHaveCount(3, { timeout: 15_000 });
  await page.getByLabel('סינון נכס').selectOption(p1!.id as string);
  await expect(page.getByLabel('סינון נכס')).toHaveValue(p1!.id as string);
  await expect(page.getByRole('button', { name: 'חזרה לתצוגת כל הנכסים המנוהלים' })).toBeVisible();
  await page.getByRole('button', { name: 'חזרה לתצוגת כל הנכסים המנוהלים' }).click();
  await expect(page.getByLabel('סינון נכס')).toHaveValue('');
});