import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test('signing — property tab vs CRM page stay separate', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `sign-ctx-${tag}`);
  const admin = serviceClient();
  const { data: prop, error } = await admin
    .from('properties')
    .insert({
      title: `נכס חתימה ${tag}`,
      address: 'רחוב 1',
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
  expect(error).toBeNull();
  const propertyId = prop!.id as string;

  await loginViaUi(page, broker.email);
  await page.goto('/broker/agreements');
  await expect(page.getByRole('heading', { name: 'הסכמי תיווך וחתימות' })).toBeVisible();

  await page.goto(`/broker/properties/${propertyId}?tab=signing`);
  await expect(page.getByText('מסמכים לחתימה').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'הסכמי תיווך וחתימות' })).toHaveCount(0);

  await page.goto(`/broker/agreements?property=${propertyId}`);
  await expect(page).toHaveURL(new RegExp(`/broker/properties/${propertyId}\\?tab=signing`));

  const stranger = await createUser('broker', `sign-str-${tag}`);
  const { data: leaked } = await stranger.client.from('signing_links').select('id').eq('property_id', propertyId);
  expect(leaked ?? []).toEqual([]);
  const { data: props } = await stranger.client.from('properties').select('id').eq('id', propertyId);
  expect(props ?? []).toEqual([]);
});