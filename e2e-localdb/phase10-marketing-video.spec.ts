import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const FIXTURE_MP4 = join(process.cwd(), 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');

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
        created_by: broker.id,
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
    void unit;
  });

  test('publish listing with synthetic mp4 appears on public listing', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const broker = await createUser('broker', `pubvid-${tag}`);
    const mp4 = readFileSync(FIXTURE_MP4);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `פרסום וידאו ${tag}`,
        address: 'רחוב 2',
        city: 'תל אביב',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 2_000_000,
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
        unit_number: `qa-${tag}`,
        unit_status: 'available',
      })
      .select('id')
      .single();
    if (uErr) throw uErr;

    const { data: listing, error: lErr } = await admin
      .from('marketing_listings')
      .insert({
        property_id: prop.id,
        unit_id: unit.id,
        listing_type: 'rent',
        title: `מודעה ${tag}`,
        description: 'בדיקת QA סינתטי',
        lifecycle_status: 'draft',
        marketing_city: 'תל אביב',
        marketing_address: 'רחוב 2',
        asking_price: 8_500,
        created_by: broker.id,
      })
      .select('id')
      .single();
    if (lErr) throw lErr;
    const { error: pubErr } = await admin
      .from('marketing_listings')
      .update({ lifecycle_status: 'published' })
      .eq('id', listing.id);
    if (pubErr) throw pubErr;

    const path = `${listing.id}/e2e-${tag}.mp4`;
    const { error: stErr } = await admin.storage
      .from('marketing-listing-videos')
      .upload(path, mp4, { contentType: 'video/mp4', upsert: true });
    if (stErr) throw stErr;
    const { error: vErr } = await admin.from('marketing_listing_videos').insert({
      listing_id: listing.id,
      storage_path: path,
      status: 'ready',
      video_role: 'primary',
      sort_order: 0,
      file_size_bytes: mp4.byteLength,
      mime_type: 'video/mp4',
      reel_primary: true,
    });
    if (vErr) throw vErr;

    await page.goto(`/market/listing/${listing.id}`);
    await expect(page.getByText('שגיאה באפליקציה')).toHaveCount(0);
    await expect(page.getByText(`מודעה ${tag}`)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('video')).toHaveCount(1);
  });
});