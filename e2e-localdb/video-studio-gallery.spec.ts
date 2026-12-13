import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('Video Studio — marketing gallery', () => {
  const admin = serviceClient();

  async function seedListing(brokerId: string, title: string) {
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `VS ${title}`,
        address: 'רחוב 1',
        city: 'תל אביב',
        broker_id: brokerId,
        owner_id: brokerId,
        created_by: brokerId,
        price: 1_000_000,
        visibility: 'private',
        kind: 'apartment',
        status: 'for_sale',
      })
      .select('id')
      .single();
    const { data: unit } = await admin
      .from('property_units')
      .insert({
        property_id: prop!.id,
        broker_id: brokerId,
        unit_number: `U-${suffix()}`,
        unit_status: 'available',
      })
      .select('id')
      .single();
    const { data: listing } = await admin
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'sale',
        lifecycle_status: 'draft',
        title,
        created_by: brokerId,
      })
      .select('id')
      .single();
    return { propId: prop!.id, unitId: unit!.id, listingId: listing!.id as string };
  }

  test('listing picker is scoped to the signed-in broker', async ({ page }) => {
    const tag = suffix();
    const owner = await createUser('broker', `vs-own-${tag}`);
    const stranger = await createUser('broker', `vs-str-${tag}`);
    const secretTitle = `גלריה סודית ${tag}`;
    await seedListing(owner.id, secretTitle);
    await seedListing(stranger.id, `גלריה שלי ${tag}`);

    await loginViaUi(page, stranger.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 25_000 });
    const options = await page.locator('select option').allTextContents();
    expect(options.some((o) => o.includes(secretTitle))).toBe(false);
    expect(options.some((o) => o.includes(`גלריה שלי ${tag}`))).toBe(true);
  });
});