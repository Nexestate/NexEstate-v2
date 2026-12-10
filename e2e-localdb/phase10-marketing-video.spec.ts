import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('Phase 10 Wave A — marketing video surfaces', () => {
  test('reels page loads without app error (empty feed ok)', async ({ page }) => {
    await page.goto('/reels');
    await expect(page.getByText('שגיאה באפליקציה')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'סרטוני נכסים' })).toBeVisible();
  });

  test('public listing page handles unknown id gracefully', async ({ page }) => {
    await page.goto('/market/listing/00000000-0000-4000-8000-000000000001');
    await expect(page.getByText('שגיאה באפליקציה')).toHaveCount(0);
    await expect(page.getByText('המודעה לא זמינה')).toBeVisible({ timeout: 15_000 });
  });

  test('broker unit listing modal shows video uploader', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const broker = await createUser('broker', `vid-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `וידאו ${tag}`,
        address: 'רחוב 1',
        city: 'חיפה',
        broker_id: broker.id,
        owner_id: broker.id,
        price: 1,
        visibility: 'private',
        featured: false,
      })
      .select('id')
      .single();
    if (error) throw error;
    const { data: unit, error: uErr } = await admin
      .from('property_units')
      .insert({
        property_id: prop.id,
        unit_number: '1',
        unit_status: 'available',
      })
      .select('id, unit_number')
      .single();
    if (uErr) throw uErr;

    await loginViaUi(page, broker.email);
    await page.goto(`/broker/properties/${prop.id}`);
    await page.getByRole('button', { name: /שיווק היחידה|המשך עריכת|עריכת מודעה/i }).first().click();
    await expect(page.getByText('סרטוני נכס')).toBeVisible({ timeout: 20_000 });
  });
});