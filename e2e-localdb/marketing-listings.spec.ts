import { expect, test } from '@playwright/test';
import { anonClient, createUser, loginViaUi, pngBuffer, serviceClient, suffix } from './helpers';

/**
 * PR #28 — unit marketing listing, UI→DB against Supabase Local.
 * Verifies the managed property / unit / lease data never change because of marketing actions.
 */
test.describe.serial('marketing listings UI→DB (Supabase Local)', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let buyer: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  let availableUnitId = '';
  let occupiedUnitId = '';
  let listingId = '';
  let propertySnapshot: Record<string, unknown> = {};
  let unitSnapshot: Record<string, unknown> = {};
  const listingTitle = `יחידה משרדית ${tag}`;
  const city = `עירבדיקה${tag}`;

  test.beforeAll(async () => {
    broker = await createUser('broker', `mkt-${tag}`);
    buyer = await createUser('buyer', `mkt-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `בניין מנוהל ${tag}`,
        address: 'רחוב הבדיקה 1',
        city,
        broker_id: broker.id,
        owner_id: broker.id,
        price: 1,
        visibility: 'private',
        featured: false,
      })
      .select('*')
      .single();
    if (error) throw error;
    propertyId = prop.id;
    propertySnapshot = prop;
    const { data: units, error: uErr } = await admin
      .from('property_units')
      .insert([
        { property_id: propertyId, broker_id: broker.id, unit_number: `A${tag}`, unit_status: 'available', monthly_rent: 5000, area_sqm: 80, floor: 2 },
        { property_id: propertyId, broker_id: broker.id, unit_number: `B${tag}`, unit_status: 'occupied', monthly_rent: 6100 },
      ])
      .select('*');
    if (uErr) throw uErr;
    availableUnitId = units!.find((u) => u.unit_number === `A${tag}`)!.id;
    occupiedUnitId = units!.find((u) => u.unit_number === `B${tag}`)!.id;
    unitSnapshot = units!.find((u) => u.id === availableUnitId)!;
  });

  test('broker drafts, uploads gallery and publishes a single unit', async ({ page }) => {
    const remoteHosts = new Set<string>();
    page.on('request', (r) => {
      const host = new URL(r.url()).host;
      if (host.endsWith('supabase.co')) remoteHosts.add(host);
    });

    await loginViaUi(page, broker.email);
    await page.goto(`/broker/properties/${propertyId}?tab=units`);
    await expect(page.getByRole('cell', { name: `B${tag}` })).toBeVisible();
    await expect(page.getByRole('button', { name: `פרסום להשכרה יחידה B${tag}` })).toHaveCount(0);
    await page.getByRole('button', { name: `פרסום להשכרה יחידה A${tag}` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('input[name="listing-title"]').fill(listingTitle);
    await dialog.locator('textarea[name="listing-description"]').fill('משרד מואר עם חניה');
    await dialog.locator('input[name="listing-price"]').fill('5600');
    await dialog.locator('input[name="listing-available"]').fill('2027-01-01');
    await dialog.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(dialog.getByTestId('listing-status')).toHaveText('טיוטה');

    await dialog.getByTestId('listing-gallery-input').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: pngBuffer() },
      { name: 'two.png', mimeType: 'image/png', buffer: pngBuffer() },
    ]);
    await expect(dialog.getByText('גלריית תמונות (2)')).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByTestId('listing-cover-badge')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'הגדר כשער' }).click();
    await expect(dialog.getByTestId('listing-cover-badge')).toHaveCount(1);

    await dialog.getByRole('button', { name: 'פרסום', exact: true }).click();
    await dialog.getByRole('button', { name: 'אישור פרסום' }).click();
    await expect(dialog.getByTestId('listing-status')).toHaveText('מפורסם');
    await page.screenshot({ path: 'test-results/localdb/pr28-broker-published.png' });

    const { data: rows } = await admin.from('marketing_listings').select('*').eq('unit_id', availableUnitId);
    expect(rows).toHaveLength(1);
    listingId = rows![0].id;
    expect(rows![0]).toMatchObject({ lifecycle_status: 'published', asking_price: 5600, title: listingTitle });
    expect(rows![0].cover_image_path).toMatch(new RegExp(`^${listingId}/`));
    const { count } = await admin.from('marketing_listing_images').select('id', { count: 'exact', head: true }).eq('listing_id', listingId);
    expect(count).toBe(2);
    expect([...remoteHosts]).toEqual([]);
  });

  test('managed property, unit and rent are unchanged by publishing', async () => {
    const { data: prop } = await admin.from('properties').select('*').eq('id', propertyId).single();
    for (const key of ['visibility', 'featured', 'status', 'price', 'title']) {
      expect(prop![key], key).toEqual(propertySnapshot[key]);
    }
    const { data: unit } = await admin.from('property_units').select('*').eq('id', availableUnitId).single();
    for (const key of ['monthly_rent', 'unit_status', 'price', 'area_sqm']) {
      expect(unit![key], key).toEqual(unitSnapshot[key]);
    }
    const { count } = await admin.from('properties').select('id', { count: 'exact', head: true }).eq('city', city);
    expect(count).toBe(1);
  });

  test('anonymous visitor searches, opens the ad and leaves a lead', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/listings?city=${encodeURIComponent(city)}`);
    const card = page.getByTestId('public-listing-card').filter({ hasText: listingTitle });
    await expect(card).toHaveCount(1);
    await page.goto(`/listings?city=${encodeURIComponent(city)}&maxPrice=1000`);
    await expect(page.getByText('לא נמצאו מודעות')).toBeVisible();

    await page.goto(`/listings/${listingId}`);
    const detail = page.getByTestId('public-listing-detail');
    await expect(detail.getByRole('heading', { name: listingTitle })).toBeVisible();
    await expect(detail.getByText('בניין מנוהל')).toHaveCount(0);
    await expect(detail.locator('img').first()).toHaveAttribute('src', /token=/);
    await page.screenshot({ path: 'test-results/localdb/pr28-public-detail.png', fullPage: true });

    await page.locator('input[name="lead-name"]').fill('ליד בדיקה');
    await page.locator('input[name="lead-phone"]').fill('050-123-4567');
    await page.getByRole('button', { name: 'שליחת פנייה' }).click();
    await expect(page.getByText('הפנייה התקבלה')).toBeVisible();
    await context.close();

    const { data: leads } = await admin.from('leads').select('*').eq('marketing_listing_id', listingId);
    expect(leads).toHaveLength(1);
    expect(leads![0]).toMatchObject({
      broker_id: broker.id,
      property_id: propertyId,
      unit_id: availableUnitId,
      source: 'marketing_listing',
      phone: '0501234567',
    });

    const again = await anonClient().rpc('submit_marketing_listing_lead', {
      p_listing_id: listingId,
      p_full_name: 'ליד בדיקה',
      p_phone: '0501234567',
    });
    expect(again.data).toBe(leads![0].id);
    const { count } = await admin.from('leads').select('id', { count: 'exact', head: true }).eq('marketing_listing_id', listingId);
    expect(count).toBe(1);
  });

  test('server-side separation: anon / UUID / unrelated user', async () => {
    const anon = anonClient();
    const base = await anon.from('marketing_listings').select('*').eq('id', listingId);
    expect(base.data ?? []).toHaveLength(0);
    const prop = await anon.from('properties').select('id').eq('id', propertyId).maybeSingle();
    expect(prop.data).toBeNull();
    const view = await anon.from('public_marketing_listings').select('*').eq('id', listingId).single();
    expect(view.data).toBeTruthy();
    expect(Object.keys(view.data!)).not.toContain('property_id');
    expect(Object.keys(view.data!)).not.toContain('created_by');
    const leadsAnon = await anon.from('leads').select('id').eq('marketing_listing_id', listingId);
    expect(leadsAnon.data ?? []).toHaveLength(0);

    const other = await buyer.client.from('marketing_listings').select('*').eq('id', listingId);
    expect(other.data ?? []).toHaveLength(0);
    await buyer.client.from('marketing_listings').update({ asking_price: 1 }).eq('id', listingId);
    const { data: after } = await admin.from('marketing_listings').select('asking_price').eq('id', listingId).single();
    expect(after!.asking_price).toBe(5600);
    const forged = await buyer.client
      .from('marketing_listings')
      .insert({ property_id: propertyId, unit_id: availableUnitId, listing_type: 'rent', title: 'זיוף' });
    expect(forged.error).toBeTruthy();
    const occupiedPublish = await broker.client
      .from('marketing_listings')
      .insert({ property_id: propertyId, unit_id: occupiedUnitId, listing_type: 'rent', title: 'יחידה תפוסה', lifecycle_status: 'published' });
    expect(occupiedPublish.error?.message).toContain('marketing_listing_unit_not_available');
  });

  test('draft images are not readable anonymously; duplicates blocked', async () => {
    const { data: draft } = await broker.client
      .from('marketing_listings')
      .insert({ property_id: propertyId, unit_id: availableUnitId, listing_type: 'rent', title: 'טיוטה כפולה' })
      .select('id')
      .single();
    const path = `${draft!.id}/private.png`;
    const up = await broker.client.storage
      .from('marketing-listing-images')
      .upload(path, new Blob([pngBuffer()], { type: 'image/png' }));
    expect(up.error).toBeNull();
    const anonSign = await anonClient().storage.from('marketing-listing-images').createSignedUrl(path, 60);
    expect(anonSign.data?.signedUrl ?? null).toBeNull();
    const buyerUpload = await buyer.client.storage
      .from('marketing-listing-images')
      .upload(`${listingId}/evil.png`, new Blob([pngBuffer()], { type: 'image/png' }));
    expect(buyerUpload.error).toBeTruthy();

    const dup = await broker.client.from('marketing_listings').update({ lifecycle_status: 'published' }).eq('id', draft!.id);
    expect(dup.error?.message ?? '').toMatch(/one_published_per_unit|duplicate/);
    await broker.client.from('marketing_listings').update({ lifecycle_status: 'removed' }).eq('id', draft!.id);
  });

  test('unit becoming occupied pauses the ad; republish only when available again', async ({ page }) => {
    await admin.from('property_units').update({ unit_status: 'occupied' }).eq('id', availableUnitId);
    const { data: paused } = await admin.from('marketing_listings').select('lifecycle_status').eq('id', listingId).single();
    expect(paused!.lifecycle_status).toBe('paused');
    const { data: prop } = await admin.from('properties').select('featured, visibility').eq('id', propertyId).single();
    expect(prop).toEqual({ featured: false, visibility: 'private' });

    const anonPage = await page.context().browser()!.newPage();
    await anonPage.goto(`/listings/${listingId}`);
    await expect(anonPage.getByText('המודעה אינה זמינה')).toBeVisible();
    await anonPage.close();

    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    const row = page.locator(`[data-listing-id="${listingId}"]`);
    await row.getByRole('button', { name: 'פרסום מחדש' }).click();
    await expect(page.getByText('לא פורסם').first()).toBeVisible();

    await admin.from('property_units').update({ unit_status: 'available' }).eq('id', availableUnitId);
    await page.reload();
    await page.locator(`[data-listing-id="${listingId}"]`).getByRole('button', { name: 'פרסום מחדש' }).click();
    await expect(page.locator(`[data-listing-id="${listingId}"]`).getByText('מפורסם')).toBeVisible();
    await page.screenshot({ path: 'test-results/localdb/pr28-marketing-table.png' });

    await page.locator(`[data-listing-id="${listingId}"]`).getByRole('button', { name: 'הסר' }).click();
    await expect(page.locator(`[data-listing-id="${listingId}"]`)).toHaveCount(0);
    const { data: removed } = await admin.from('marketing_listings').select('lifecycle_status, removed_at').eq('id', listingId).single();
    expect(removed!.lifecycle_status).toBe('removed');
    expect(removed!.removed_at).toBeTruthy();
  });
});
