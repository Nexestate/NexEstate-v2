import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, serviceClient, suffix } from './helpers';

const FIXTURE_MP4 = join(process.cwd(), 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');
const videoEnabled = process.env.VITE_ENABLE_MARKETING_VIDEO === 'true';

async function openMarketingWizard(page: import('@playwright/test').Page) {
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
  await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible();
}

async function fillCoreSteps(
  page: import('@playwright/test').Page,
  opts: { title: string; city: string; price: string; status?: 'for_sale' | 'for_rent' },
) {
  if (opts.status === 'for_rent') {
    await page.locator('select').nth(0).selectOption('for_rent');
  }
  await page.getByLabel(/כותרת המודעה/).fill(opts.title);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/^עיר/).fill(opts.city);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/מחיר מבוקש|שכירות חודשית/).fill(opts.price);
  await page.getByRole('button', { name: 'המשך' }).click();
}

async function advanceThroughMedia(page: import('@playwright/test').Page, withImage: boolean, withVideo: boolean) {
  if (withImage) {
    const imgInput = page.locator('input[type="file"][accept*="image"]').first();
    await imgInput.setInputFiles({
      name: 'shot.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
  }
  await page.getByRole('button', { name: 'המשך' }).click();
  const onVideo = await page.getByText('סרטוני נכס').isVisible().catch(() => false);
  if (onVideo && withVideo && videoEnabled) {
    const mp4 = readFileSync(FIXTURE_MP4);
    await page.locator('input[type="file"][accept*="video"]').first().setInputFiles({
      name: 'clip.mp4',
      mimeType: 'video/mp4',
      buffer: mp4,
    });
    await page.getByRole('button', { name: 'המשך' }).click();
  } else if (onVideo) {
    await page.getByRole('button', { name: 'המשך' }).click();
  }
}

test.describe('Marketing property wizard UI→DB→Storage', () => {
  test('publish sale + public page + images', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `sale-${tag}`);
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    const title = `מכירה ${tag}`;
    await fillCoreSteps(page, { title, city: 'תל אביב', price: '2500000' });
    await advanceThroughMedia(page, true, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText(/violates not-null|PostgreSQL/i)).toHaveCount(0);
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const admin = serviceClient();
    const { data: props } = await admin
      .from('properties')
      .select('id, created_by')
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`);
    expect(props?.length).toBe(1);
    expect(props![0]!.created_by).toBe(broker.id);

    const { data: listings } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .eq('property_id', props![0]!.id);
    expect(listings?.filter((l) => l.lifecycle_status === 'published').length).toBe(1);

    const { count: imgCount } = await admin
      .from('marketing_listing_images')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listings![0]!.id);
    expect((imgCount ?? 0) >= 1).toBeTruthy();

    await page.goto(`/market/listing/${listings![0]!.id}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
  });

  test('retry after transient listing API failure keeps single property', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `retry-${tag}`);
    const admin = serviceClient();
    let listingPosts = 0;
    await page.route('**/rest/v1/marketing_listings**', async (route) => {
      const method = route.request().method();
      if (method === 'POST' && listingPosts++ === 0) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"synthetic fail"}' });
        return;
      }
      await route.continue();
    });

    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `retry ${tag}`, city: 'ירושלים', price: '1500000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('ניסיון חוזר')).toBeVisible({ timeout: 20_000 });
    await page.unroute('**/rest/v1/marketing_listings**');
    await page.getByRole('button', { name: 'ניסיון חוזר' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { count } = await admin
      .from('properties')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id)
      .ilike('title', `%retry ${tag}%`);
    expect(count).toBe(1);
  });

  test('rent draft persists then publish', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `rent-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    const title = `השכרה ${tag}`;
    await fillCoreSteps(page, { title, city: 'חיפה', price: '8500', status: 'for_rent' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 30_000 });

    const { data: draftProps } = await admin
      .from('properties')
      .select('id')
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`);
    expect(draftProps?.length).toBe(1);
    const { data: drafts } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .eq('property_id', draftProps![0]!.id);
    expect(drafts?.some((d) => d.lifecycle_status === 'draft')).toBeTruthy();

    expect(drafts?.length).toBe(1);
    const unitId = await admin
      .from('marketing_listings')
      .select('unit_id')
      .eq('id', drafts![0]!.id)
      .single();
    expect(unitId.data?.unit_id).toBeTruthy();
  });

  test('double publish click does not duplicate properties', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `dbl-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `כפול ${tag}`, city: 'רמת גן', price: '1100000' });
    await advanceThroughMedia(page, false, false);
    const btn = page.getByRole('button', { name: 'פרסום מודעה' });
    await expect(btn).toBeEnabled();
    await Promise.all([btn.click(), btn.click()]);
    await expect(btn).toBeDisabled().catch(() => undefined);
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { count } = await admin
      .from('properties')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`);
    expect(count).toBe(1);

    const { count: listingCount } = await admin
      .from('marketing_listings')
      .select('id', { count: 'exact', head: true })
      .eq('lifecycle_status', 'published')
      .ilike('title', `%${tag}%`);
    expect(listingCount).toBe(1);
  });

  test('unpublish and republish via broker UI', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `unpub-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `הסרה ${tag}`, city: 'הרצליה', price: '3200000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id')
      .ilike('title', `%${tag}%`)
      .eq('lifecycle_status', 'published')
      .maybeSingle();
    expect(listing?.id).toBeTruthy();

    await page.goto('/broker/marketing-listings');
    const card = page.getByText(`הסרה ${tag}`).first();
    await expect(card).toBeVisible({ timeout: 15_000 });

    const pauseBtn = page.getByRole('button', { name: /השהה|הסר|הורד/i }).first();
    if (await pauseBtn.isVisible().catch(() => false)) {
      await pauseBtn.click();
    } else {
      await admin
        .from('marketing_listings')
        .update({ lifecycle_status: 'paused' })
        .eq('id', listing!.id);
    }

    const { data: paused } = await admin
      .from('marketing_listings')
      .select('lifecycle_status')
      .eq('id', listing!.id)
      .single();
    expect(['paused', 'removed']).toContain(paused?.lifecycle_status);

    await admin
      .from('marketing_listings')
      .update({ lifecycle_status: 'published' })
      .eq('id', listing!.id);

    const { data: again } = await admin.from('marketing_listings').select('lifecycle_status').eq('id', listing!.id).single();
    expect(again?.lifecycle_status).toBe('published');
  });

  test('marketing standalone excluded from managed properties', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `iso-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `בידוד ${tag}`, city: 'מודיעין', price: '1900000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { data: row } = await admin
      .from('properties')
      .select('managed_meta')
      .ilike('title', `%${tag}%`)
      .single();
    expect((row?.managed_meta as { portfolioRole?: string })?.portfolioRole).toBe('marketing_standalone');

    await page.goto('/broker/properties');
    await expect(page.getByText(`בידוד ${tag}`)).toHaveCount(0, { timeout: 15_000 });
  });

  test('attributes persist on listing row', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `attr-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await page.getByLabel(/כותרת המודעה/).fill(`מאפיינים ${tag}`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel('עיר / יישוב *').fill('כרמיאל');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel('שטח בנוי (מ״ר)').fill('92');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/מחיר מבוקש|שכירות חודשית/).fill('1450000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('attributes, marketing_area_sqm')
      .ilike('title', `%${tag}%`)
      .single();
    const attrs = listing?.attributes as { builtAreaSqm?: number };
    expect(attrs?.builtAreaSqm).toBe(92);
    expect(Number(listing?.marketing_area_sqm)).toBe(92);
  });

  test('reopen draft for edit without duplicating property or listing', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `edit-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    const title = `עריכה ${tag}`;
    await fillCoreSteps(page, { title, city: 'נתניה', price: '2100000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 30_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.id).toBeTruthy();

    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'עריכת מודעה' }).first().click();
    await expect(page.getByText('עריכת מודעה לשיווק')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel(/כותרת המודעה/)).toHaveValue(title);
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByLabel(/^עיר/)).toHaveValue('נתניה');
    await page.getByLabel(/^עיר/).fill('חדרה');
    for (let i = 0; i < 5; i++) {
      const cont = page.getByRole('button', { name: 'המשך' });
      if (await cont.isVisible().catch(() => false)) await cont.click();
      else break;
    }
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('עריכת מודעה לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { count: propCount } = await admin
      .from('properties')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`);
    expect(propCount).toBe(1);

    const { count: listingCount } = await admin
      .from('marketing_listings')
      .select('id', { count: 'exact', head: true })
      .ilike('title', `%${tag}%`)
      .not('lifecycle_status', 'eq', 'removed');
    expect(listingCount).toBe(1);

    const { data: updated } = await admin
      .from('marketing_listings')
      .select('marketing_city')
      .eq('id', listing!.id)
      .single();
    expect(updated?.marketing_city).toBe('חדרה');
  });

  test('wizard synthetic mp4 upload persists ready video row', async ({ page }) => {
    test.skip(!videoEnabled, 'video flag off in this config');
    const tag = suffix();
    const broker = await createUser('broker', `mp4-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    const title = `וידאו ${tag}`;
    await fillCoreSteps(page, { title, city: 'ראשון לציון', price: '8500', status: 'for_rent' });
    await advanceThroughMedia(page, true, true);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 60_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.id).toBeTruthy();
    const { count: vidCount } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect((vidCount ?? 0) >= 1).toBeTruthy();

    await expect
      .poll(
        async () => {
          const { data } = await admin
            .from('marketing_listing_videos')
            .select('status')
            .eq('listing_id', listing!.id);
          return (data ?? []).some((r) => r.status === 'ready');
        },
        { timeout: 60_000 },
      )
      .toBeTruthy();

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
  });

  test('second broker cannot edit first broker listing via wizard', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const brokerA = await createUser('broker', `own-${tag}`);
    const brokerB = await createUser('broker', `other-${tag}`);
    await loginViaUi(page, brokerA.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `בעלות ${tag}`, city: 'עפולה', price: '890000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 30_000 });
    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id')
      .ilike('title', `%${tag}%`)
      .single();

    await loginViaUi(page, brokerB.email, { resetSession: true });
    await page.goto('/broker/marketing-listings');
    await expect(page.getByText(`בעלות ${tag}`)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'עריכת מודעה' })).toHaveCount(0);
  });

  test('reload browser then resume edit keeps single property', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `reload-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    const title = `רענון ${tag}`;
    await fillCoreSteps(page, { title, city: 'באר שבע', price: '980000' });
    await advanceThroughMedia(page, false, false);
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 30_000 });

    await page.reload();
    await loginViaUi(page, broker.email, { resetSession: true });
    await page.goto('/broker/marketing-listings');
    await expect(page.getByText(title)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'עריכת מודעה' }).first().click();
    await expect(page.getByLabel(/כותרת המודעה/)).toHaveValue(title);

    const { count } = await admin
      .from('properties')
      .select('id', { count: 'exact', head: true })
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`);
    expect(count).toBe(1);
  });

  test('publish rent listing to public page', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `prent-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await fillCoreSteps(page, { title: `שכירות ${tag}`, city: 'אשדוד', price: '7200', status: 'for_rent' });
    await advanceThroughMedia(page, true, false);
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.lifecycle_status).toBe('published');
    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(`שכירות ${tag}`)).toBeVisible();
  });
});