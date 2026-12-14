import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { evidencePath } from './evidence';
import { anonClient, createUser, loginViaUi, serviceClient, suffix } from './helpers';

const SHOTS = evidencePath('audit', 'after', 'wave-d');

test.describe('Wave D — real marketing performance', () => {
  test('view + contact click + lead flow, counted honestly and isolated per broker', async ({ page, browser }) => {
    mkdirSync(SHOTS, { recursive: true });
    const admin = serviceClient();
    const tag = suffix();
    const brokerA = await createUser('broker', `wd-a-${tag}`);
    const brokerB = await createUser('broker', `wd-b-${tag}`);

    const { data: prop, error: pErr } = await admin
      .from('properties')
      .insert({
        title: `WaveD ${tag}`,
        address: 'רחוב 4',
        city: 'חיפה',
        broker_id: brokerA.id,
        owner_id: brokerA.id,
        created_by: brokerA.id,
        price: 1,
        visibility: 'public',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();
    expect(pErr).toBeNull();
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: prop!.id, broker_id: brokerA.id, unit_number: `W${tag}`, unit_status: 'available' })
      .select('id')
      .single();
    const title = `דירה למבחן ביצועים ${tag}`;
    const { data: listing, error: lErr } = await brokerA.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'rent',
        lifecycle_status: 'published',
        title,
        marketing_city: 'חיפה',
        asking_price: 6200,
      })
      .select('id')
      .single();
    expect(lErr).toBeNull();
    const listingId = listing!.id as string;

    const countEvents = async (type: string) => {
      const { count } = await admin
        .from('marketing_listing_events')
        .select('id', { count: 'exact', head: true })
        .eq('listing_id', listingId)
        .eq('event_type', type);
      return count ?? 0;
    };

    // Anonymous visitor, mobile width.
    const visitorCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });
    const visitor = await visitorCtx.newPage();
    await visitor.goto(`/market/listing/${listingId}`);
    await expect(visitor.getByRole('heading', { name: title })).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => countEvents('listing_view')).toBe(1);

    // Opening the form is a contact click, not a lead.
    await visitor.getByRole('button', { name: 'יצירת קשר' }).click();
    await expect(visitor.getByRole('heading', { name: 'פנייה על הנכס' })).toBeVisible();
    await expect.poll(() => countEvents('contact')).toBe(1);
    const leadsFor = async () => {
      const { data } = await admin.from('leads').select('id, broker_id, source').eq('marketing_listing_id', listingId);
      return data ?? [];
    };
    expect(await leadsFor()).toHaveLength(0);

    await visitor.getByLabel('שם מלא').fill('מבקר בדיקה');
    await visitor.getByRole('button', { name: 'שליחה' }).click();
    const phoneMsg = await visitor.getByLabel('טלפון').evaluate((el) => (el as HTMLInputElement).validationMessage);
    expect(phoneMsg).toBe('יש למלא שדה זה');
    await visitor.getByLabel('טלפון').fill('050-1234567');
    await visitor.getByLabel('הודעה').fill('מעוניין לתאם צפייה');
    await visitor.screenshot({ path: `${SHOTS}/public-listing-lead-form-390.png`, fullPage: true });
    await visitor.getByRole('button', { name: 'שליחה' }).click();
    await expect(visitor.getByRole('status')).toContainText('הפנייה נשלחה');
    await visitor.screenshot({ path: `${SHOTS}/public-listing-lead-sent-390.png`, fullPage: true });

    await expect.poll(async () => (await leadsFor()).length).toBe(1);
    const [lead] = await leadsFor();
    expect(lead!.broker_id).toBe(brokerA.id);
    expect(lead!.source).toBe('marketing_listing');

    // Same phone again within 24h → server dedupes, still one lead.
    await anonClient().rpc('submit_marketing_listing_lead', {
      p_listing_id: listingId,
      p_full_name: 'מבקר בדיקה',
      p_phone: '0501234567',
    });
    expect(await leadsFor()).toHaveLength(1);
    await visitorCtx.close();

    // Broker A sees exactly the measured numbers.
    await loginViaUi(page, brokerA.email);
    await page.goto('/broker/marketing-performance');
    const row = page.getByRole('list', { name: 'ביצועים לפי מודעה' }).getByRole('listitem').filter({ hasText: title });
    await expect(row).toBeVisible({ timeout: 20_000 });
    for (const [label, value] of [
      ['סשנים', '1'],
      ['לחיצות', '1'],
      ['לידים', '1'],
      ['סרטון', '0'],
      ['השלמה', '0'],
    ] as const) {
      await expect(row.locator('div', { has: page.locator('dt', { hasText: label }) }).locator('dd')).toHaveText(value);
    }
    await expect(page.getByText('איך נמדד')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/performance-1280.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/performance-390.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Broker B and anon never see broker A's listing.
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const bRows = await brokerB.client.rpc('my_marketing_listing_performance', { p_since: since });
    expect(bRows.error).toBeNull();
    expect((bRows.data ?? []).map((r: { listing_id: string }) => r.listing_id)).not.toContain(listingId);
    const anonRows = await anonClient().rpc('my_marketing_listing_performance', { p_since: since });
    expect(anonRows.error).not.toBeNull();
  });

  test('video completion is counted; contact is not a lead', async () => {
    const admin = serviceClient();
    const tag = suffix();
    const broker = await createUser('broker', `wd-vid-${tag}`);
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `Vid ${tag}`,
        address: 'רח 1',
        city: 'חיפה',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'public',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: prop!.id, broker_id: broker.id, unit_number: 'V1', unit_status: 'available' })
      .select('id')
      .single();
    const { data: listing } = await broker.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'rent',
        lifecycle_status: 'published',
        title: `סרטון ${tag}`,
        marketing_city: 'חיפה',
        asking_price: 5000,
      })
      .select('id')
      .single();
    const listingId = listing!.id as string;

    await admin.from('marketing_listing_videos').insert({
      listing_id: listingId,
      storage_path: `${listingId}/test-${tag}.mp4`,
      status: 'ready',
      video_role: 'primary',
      sort_order: 0,
      file_size_bytes: 1024,
      mime_type: 'video/mp4',
    });

    const { error: vcErr } = await anonClient().rpc('record_marketing_listing_event', {
      p_listing_id: listingId,
      p_event_type: 'video_complete',
      p_metadata: {},
      p_session_key: `wd-vid-${tag}`,
    });
    expect(vcErr).toBeNull();

    const since = new Date(Date.now() - 86_400_000).toISOString();
    const rows = await broker.client.rpc('my_marketing_listing_performance', { p_since: since });
    expect(rows.error).toBeNull();
    const row = (rows.data ?? []).find((r: { listing_id: string }) => r.listing_id === listingId);
    expect(row?.video_completes).toBe(1);
    expect(row?.leads).toBe(0);
  });

  test('broker with no listings gets an honest empty state', async ({ page }) => {
    const broker = await createUser('broker', `wd-empty-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-performance');
    await expect(page.getByText('אין עדיין מודעות לשיווק')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('סשנים ייחודיים')).toHaveCount(0);
  });
});
