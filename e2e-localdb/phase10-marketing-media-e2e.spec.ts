import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, serviceClient, suffix } from './helpers';

const FIXTURE_MP4 = join(process.cwd(), 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');

async function publishListingWithVideo(page: import('@playwright/test').Page, title: string) {
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
  const dialog = page.getByRole('dialog', { name: /הוספת נכס לשיווק/ });
  await page.locator('select').nth(0).selectOption('for_rent');
  await page.getByLabel(/כותרת המודעה/).fill(title);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/^עיר/).fill('פתח תקווה');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/שכירות חודשית|מחיר מבוקש/).fill('11000');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.locator('input[type="file"][accept*="image"]').first().setInputFiles({
    name: 'c.png',
    mimeType: 'image/png',
    buffer: pngBuffer(),
  });
  await page.getByRole('button', { name: 'המשך' }).click();
  const mp4 = readFileSync(FIXTURE_MP4);
  await page.locator('input[type="file"][accept*="video"]').first().setInputFiles({
    name: 'reel-vertical.mp4',
    mimeType: 'video/mp4',
    buffer: mp4,
  });
  await expect(dialog.getByRole('textbox', { name: 'כותרת הסרטון' })).toHaveValue(/reel-vertical/i, {
    timeout: 60_000,
  });
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'פרסום מודעה' }).click();
  await expect(page.getByRole('heading', { name: 'הוספת נכס לשיווק' })).toHaveCount(0, { timeout: 90_000 });
}

test.describe('Phase 10 marketing media lifecycle E2E', () => {
  test.setTimeout(300_000);

  test('unpublish and republish via broker UI hides and restores public listing', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `lc-${tag}`);
    const admin = serviceClient();
    const title = `מחזור ${tag}`;
    await loginViaUi(page, broker.email);
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.lifecycle_status).toBe('published');

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });

    await page.goto('/broker/marketing-listings');
    const card = page.locator('h3').filter({ hasText: title }).locator('xpath=ancestor::*[contains(@class,"rounded")]').first();
    await card.getByRole('button', { name: 'השהיית פרסום' }).click();
    await expect
      .poll(
        async () => {
          const { data } = await admin
            .from('marketing_listings')
            .select('lifecycle_status')
            .eq('id', listing!.id)
            .single();
          return data?.lifecycle_status;
        },
        { timeout: 15_000 },
      )
      .toBe('paused');

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText('המודעה לא זמינה')).toBeVisible({ timeout: 20_000 });

    const { count: publicVid } = await admin
      .from('public_marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect(publicVid ?? 0).toBe(0);

    const { count: privateVid } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect((privateVid ?? 0) >= 1).toBeTruthy();

    await page.goto('/broker/marketing-listings');
    const card2 = page.locator('h3').filter({ hasText: title }).locator('xpath=ancestor::*[contains(@class,"rounded")]').first();
    await card2.getByRole('button', { name: 'פרסום מחדש' }).click();
    await expect
      .poll(
        async () => {
          const { data } = await admin
            .from('marketing_listings')
            .select('lifecycle_status')
            .eq('id', listing!.id)
            .single();
          return data?.lifecycle_status;
        },
        { timeout: 15_000 },
      )
      .toBe('published');

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
    const nextBtn = page.getByRole('button', { name: 'הבא' });
    if (await nextBtn.isVisible().catch(() => false)) await nextBtn.click();
    const video = page.locator('video').first();
    await expect(video).toBeVisible({ timeout: 15_000 });
  });

  test('edit listing removes video without orphan storage row', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `delvid-${tag}`);
    const admin = serviceClient();
    const title = `מחיקת וידאו ${tag}`;
    await loginViaUi(page, broker.email);
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin.from('marketing_listings').select('id').ilike('title', `%${tag}%`).single();
    const { data: before } = await admin
      .from('marketing_listing_videos')
      .select('id, storage_path')
      .eq('listing_id', listing!.id);
    expect((before ?? []).length).toBeGreaterThan(0);
    const paths = (before ?? []).map((r) => r.storage_path as string);

    await page.goto('/broker/marketing-listings');
    await page.locator('h3').filter({ hasText: title }).locator('xpath=ancestor::*[contains(@class,"rounded")]').first()
      .getByRole('button', { name: 'עריכת מודעה' }).click();
    const dialog = page.getByRole('dialog', { name: /עריכת מודעה/ });
    for (let i = 0; i < 8; i++) {
      if (await dialog.getByRole('button', { name: 'הסרה' }).first().isVisible().catch(() => false)) break;
      const next = dialog.getByRole('button', { name: 'המשך' });
      if (!(await next.isVisible().catch(() => false))) break;
      await next.click();
    }
    await dialog.getByRole('button', { name: 'הסרה' }).first().click();
    await dialog.getByRole('button', { name: 'המשך' }).click();
    await dialog.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60_000 });

    const { count } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect(count ?? 0).toBe(0);

    for (const path of paths) {
      const { data: listed } = await admin.storage.from('marketing-listing-videos').list(listing!.id);
      const names = (listed ?? []).map((o) => o.name);
      const base = path.split('/').pop() ?? '';
      expect(names.some((n) => n === base || path.endsWith(n))).toBeFalsy();
    }
  });

  test('second broker cannot pause first broker listing', async ({ page }) => {
    const tag = suffix();
    const admin = serviceClient();
    const a = await createUser('broker', `own-${tag}`);
    const b = await createUser('broker', `oth-${tag}`);
    await loginViaUi(page, a.email);
    const title = `בידוד מדיה ${tag}`;
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin.from('marketing_listings').select('id').ilike('title', `%${tag}%`).single();

    await loginViaUi(page, b.email, { resetSession: true });
    await page.goto('/broker/marketing-listings');
    await expect(page.getByText(title)).toHaveCount(0);
    const { data: rows, error } = await b.client
      .from('marketing_listings')
      .update({ lifecycle_status: 'paused' })
      .eq('id', listing!.id)
      .select('id');
    expect(error).toBeNull();
    expect(rows?.length ?? 0).toBe(0);
    const { data: still } = await admin
      .from('marketing_listings')
      .select('lifecycle_status')
      .eq('id', listing!.id)
      .single();
    expect(still?.lifecycle_status).toBe('published');
  });
});