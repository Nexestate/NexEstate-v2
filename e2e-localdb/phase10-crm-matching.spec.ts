import { expect, test } from '@playwright/test';
import { anonClient, createUser, loginViaUi, PASSWORD, serviceClient, suffix } from './helpers';

test.describe('Phase 10 Wave C — CRM client listing match', () => {
  test.setTimeout(180_000);

  test('match explain, offer UI→DB, cross-broker offer denied', async ({ page }) => {
    const tag = suffix();
    const brokerA = await createUser('broker', `cma-${tag}`);
    const brokerB = await createUser('broker', `cmb-${tag}`);
    const admin = serviceClient();

    const prop = await admin
      .from('properties')
      .insert({
        title: `CRM Match ${tag}`,
        address: 'רחוב 1',
        city: 'תל אביב',
        broker_id: brokerA.id,
        owner_id: brokerA.id,
        price: 2_000_000,
        visibility: 'private',
        kind: 'apartment',
        status: 'for_sale',
        created_by: brokerA.id,
      })
      .select('id')
      .single();
    expect(prop.error).toBeNull();

    const unit = await admin
      .from('property_units')
      .insert({
        property_id: prop.data!.id,
        broker_id: brokerA.id,
        unit_number: `CRM-${tag}`,
        unit_status: 'available',
      })
      .select('id')
      .single();
    expect(unit.error).toBeNull();

    const listingTitle = `מודעת התאמה ${tag}`;
    const listing = await admin
      .from('marketing_listings')
      .insert({
        property_id: prop.data!.id,
        unit_id: unit.data!.id,
        listing_type: 'sale',
        title: listingTitle,
        lifecycle_status: 'published',
        created_by: brokerA.id,
        marketing_city: 'תל אביב',
        marketing_region: 'מרכז',
        asking_price: 2_000_000,
        marketing_area_sqm: 90,
        attributes: {
          schemaVersion: 1,
          subtype: 'apartment',
          rooms: 4,
          amenities: { parking: true, mamad: true },
        },
      })
      .select('id')
      .single();
    expect(listing.error).toBeNull();

    const clientName = `קונה ${tag}`;
    const client = await admin
      .from('clients')
      .insert({
        broker_id: brokerA.id,
        full_name: clientName,
        type: 'buyer',
        budget_max: 2_500_000,
        preferred_cities: ['תל אביב'],
        min_rooms: 3,
        matching_preferences: { schemaVersion: 1, dealType: 'sale', regions: ['מרכז'] },
      })
      .select('id')
      .single();
    expect(client.error).toBeNull();

    await loginViaUi(page, brokerA.email);
    await page.goto('/broker/clients');
    await page.getByText(clientName).first().click();
    await page.getByRole('tab', { name: 'נכסים מוצעים' }).click();
    await expect(page.getByRole('link', { name: listingTitle })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('התאמה טובה', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/\d+%/)).toHaveCount(0);

    await page.getByRole('button', { name: 'סימון כהוצע' }).click();
    await expect
      .poll(
        async () => {
          const { count } = await admin
            .from('client_listing_offers')
            .select('id', { count: 'exact', head: true })
            .eq('client_id', client.data!.id)
            .eq('listing_id', listing.data!.id)
            .eq('broker_id', brokerA.id)
            .eq('status', 'offered');
          return count ?? 0;
        },
        { timeout: 15_000 },
      )
      .toBe(1);

    const siB = await anonClient().auth.signInWithPassword({
      email: brokerB.email,
      password: PASSWORD,
    });
    expect(siB.error).toBeNull();
    const secondOffer = await anonClient()
      .from('client_listing_offers')
      .upsert(
        {
          client_id: client.data!.id,
          listing_id: listing.data!.id,
          broker_id: brokerB.id,
          status: 'offered',
        },
        { onConflict: 'client_id,listing_id' },
      )
      .select('id');
    expect(secondOffer.error || (secondOffer.data ?? []).length === 0).toBeTruthy();
  });
});