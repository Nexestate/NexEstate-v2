import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('Unit marketing UI → Supabase Local', () => {
  test('draft persists after save, refresh, and re-login', async ({ page, browser }) => {
    const tag = suffix();
    const { email, id: brokerId } = await createUser('broker', tag);
    const admin = serviceClient();

    const prop = await admin
      .from('properties')
      .insert({
        title: `Mkt Playwright ${tag}`,
        address: 'רחוב בדיקה 2',
        city: 'תל אביב',
        broker_id: brokerId,
        owner_id: brokerId,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();
    expect(prop.error).toBeNull();

    const unit = await admin
      .from('property_units')
      .insert({
        property_id: prop.data!.id,
        broker_id: brokerId,
        unit_number: `P${tag}`,
        unit_status: 'available',
        monthly_rent: 5200,
      })
      .select('id')
      .single();
    expect(unit.error).toBeNull();

    const propertyId = prop.data!.id;
    const unitId = unit.data!.id;
    const listingTitle = `Playwright QA ${tag}`;

    await loginViaUi(page, email);
    await page.goto(`/broker/properties/${propertyId}?tab=units`);
    await page.getByTestId(`unit-marketing-btn-${unitId}`).click();
    await expect(page.getByRole('heading', { name: 'שיווק היחידה' })).toBeVisible();
    await page.getByLabel('כותרת מודעה').fill(listingTitle);
    await page.getByRole('button', { name: 'שמור טיוטה' }).click();
    await expect(page.getByText('נשמר ב-Supabase')).toBeVisible({ timeout: 15_000 });

    const { data: rows } = await admin
      .from('marketing_listings')
      .select('id, title, lifecycle_status')
      .eq('unit_id', unitId);
    expect(rows?.length).toBe(1);
    expect(rows![0].title).toBe(listingTitle);
    const listingId = rows![0].id as string;

    await page.reload();
    await page.getByTestId(`unit-marketing-btn-${unitId}`).click();
    await expect(page.getByLabel('כותרת מודעה')).toHaveValue(listingTitle);

    await page.context().clearCookies();
    await loginViaUi(page, email);
    await page.goto(`/broker/properties/${propertyId}?tab=units`);
    await page.getByTestId(`unit-marketing-btn-${unitId}`).click();
    await expect(page.getByLabel('כותרת מודעה')).toHaveValue(listingTitle);

    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    const buyer = await createUser('buyer', `mkt-${tag}`);
    await loginViaUi(page2, buyer.email);
    const denied = await buyer.client
      .from('marketing_listings')
      .update({ title: 'hack' })
      .eq('id', listingId);
    expect(denied.error).toBeTruthy();
    await ctx2.close();

    const dup = await admin
      .from('marketing_listings')
      .insert({
        property_id: propertyId,
        unit_id: unitId,
        listing_type: 'rent',
        lifecycle_status: 'draft',
        title: 'dup',
        created_by: brokerId,
      });
    expect(dup.error).toBeTruthy();
  });
});