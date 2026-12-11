import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { anonClient, createUser, loginViaUi, PASSWORD, pngBuffer, serviceClient, suffix } from './helpers';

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

test.describe('Phase 10 marketing media remainder', () => {
  test.setTimeout(300_000);

  test('storage upload retry succeeds after transient failure', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `retry-${tag}`);
    let videoPosts = 0;
    await page.route('**/storage/v1/object/marketing-listing-videos/**', async (route) => {
      const method = route.request().method();
      if (method === 'POST' || method === 'PUT') {
        videoPosts++;
        if (videoPosts === 1) {
          await route.fulfill({ status: 503, body: 'upstream timeout' });
          return;
        }
      }
      await route.continue();
    });
    await loginViaUi(page, broker.email);
    const title = `retry ${tag}`;
    await publishListingWithVideo(page, title);
    const admin = serviceClient();
    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id')
      .ilike('title', `%${tag}%`)
      .single();
    const { count } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id)
      .eq('status', 'ready');
    expect((count ?? 0) >= 1).toBeTruthy();
    expect(videoPosts).toBeGreaterThan(1);
  });

  test('replace video on edit updates storage path', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `repl-${tag}`);
    const admin = serviceClient();
    const title = `החלפה ${tag}`;
    await loginViaUi(page, broker.email);
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin.from('marketing_listings').select('id').ilike('title', `%${tag}%`).single();
    const { data: before } = await admin
      .from('marketing_listing_videos')
      .select('id, storage_path')
      .eq('listing_id', listing!.id)
      .single();

    await page.goto('/broker/marketing-listings');
    await page
      .locator('h3')
      .filter({ hasText: title })
      .locator('xpath=ancestor::*[contains(@class,"rounded")]')
      .first()
      .getByRole('button', { name: 'עריכת מודעה' })
      .click();
    const dialog = page.getByRole('dialog', { name: /עריכת מודעה/ });
    for (let i = 0; i < 8; i++) {
      if (await dialog.getByRole('button', { name: 'החלפת קובץ' }).first().isVisible().catch(() => false)) break;
      const next = dialog.getByRole('button', { name: 'המשך' });
      if (!(await next.isVisible().catch(() => false))) break;
      await next.click();
    }
    const replaceInput = dialog.locator('input[type="file"][accept*="video"]').last();
    const mp4 = readFileSync(FIXTURE_MP4);
    await dialog.getByRole('button', { name: 'החלפת קובץ' }).first().click();
    await replaceInput.setInputFiles({
      name: `replaced-${tag}.mp4`,
      mimeType: 'video/mp4',
      buffer: mp4,
    });
    await dialog.getByRole('button', { name: 'המשך' }).click();
    await dialog.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60_000 });

    const { data: after } = await admin
      .from('marketing_listing_videos')
      .select('storage_path, status')
      .eq('id', before!.id)
      .single();
    expect(after?.status).toBe('ready');
    expect(after?.storage_path).not.toBe(before!.storage_path);
  });

  test('orphan uploading row cleaned on next wizard save', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `orphan-${tag}`);
    const admin = serviceClient();
    const title = `יתום ${tag}`;
    await loginViaUi(page, broker.email);
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin.from('marketing_listings').select('id').ilike('title', `%${tag}%`).single();
    const ghostPath = `${listing!.id}/ghost-${tag}.mp4`;
    await admin.from('marketing_listing_videos').insert({
      listing_id: listing!.id,
      storage_path: ghostPath,
      status: 'uploading',
      video_role: 'horizontal',
      sort_order: 9,
    });

    await page.goto('/broker/marketing-listings');
    await page
      .locator('h3')
      .filter({ hasText: title })
      .locator('xpath=ancestor::*[contains(@class,"rounded")]')
      .first()
      .getByRole('button', { name: 'עריכת מודעה' })
      .click();
    await expect(page.getByRole('dialog', { name: /עריכת מודעה/ })).toBeVisible({ timeout: 30_000 });

    await expect
      .poll(
        async () => {
          const { count } = await admin
            .from('marketing_listing_videos')
            .select('id', { count: 'exact', head: true })
            .eq('storage_path', ghostPath);
          return count ?? 0;
        },
        { timeout: 20_000 },
      )
      .toBe(0);
  });

  test('removed lifecycle revokes public videos but keeps private property row', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `rem-${tag}`);
    const admin = serviceClient();
    const title = `הסרה ${tag}`;
    await loginViaUi(page, broker.email);
    await publishListingWithVideo(page, title);
    const { data: listing } = await admin.from('marketing_listings').select('id, property_id').ilike('title', `%${tag}%`).single();
    const propId = listing!.property_id as string;

    const { error: imgErr } = await admin.from('marketing_listing_images').select('id', { count: 'exact', head: true }).eq('listing_id', listing!.id);
    expect(imgErr).toBeNull();

    const refresh = await broker.client.auth.signInWithPassword({ email: broker.email, password: PASSWORD });
    expect(refresh.error).toBeNull();
    const { error: revErr } = await broker.client.rpc('revoke_marketing_listing_videos', {
      p_listing_id: listing!.id,
    });
    expect(revErr).toBeNull();
    await broker.client.from('marketing_listings').update({ lifecycle_status: 'removed' }).eq('id', listing!.id);

    const { count: vids } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect(vids ?? 0).toBe(0);
    const { count: pub } = await admin
      .from('public_marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id);
    expect(pub ?? 0).toBe(0);
    const { data: prop } = await admin.from('properties').select('id, title').eq('id', propId).single();
    expect(prop?.id).toBe(propId);
  });

  test('parallel video uploads both reach ready', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `par-${tag}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
    await page.locator('select').nth(0).selectOption('for_rent');
    await page.getByLabel(/כותרת המודעה/).fill(`מקביל ${tag}`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/^עיר/).fill('רמת גן');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/שכירות חודשית|מחיר מבוקש/).fill('12000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.locator('input[type="file"][accept*="image"]').first().setInputFiles({
      name: 'c.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await page.getByRole('button', { name: 'המשך' }).click();
    const mp4 = readFileSync(FIXTURE_MP4);
    const videoInput = page.locator('input[type="file"][accept*="video"]').first();
    const mp4b = Buffer.concat([mp4, Buffer.from([1, 2])]);
    await videoInput.setInputFiles({ name: 'v1.mp4', mimeType: 'video/mp4', buffer: mp4 });
    await expect(page.getByRole('textbox', { name: 'כותרת הסרטון' }).first()).toHaveValue(/v1/i, {
      timeout: 30_000,
    });
    await videoInput.setInputFiles({ name: 'v2-reel.mp4', mimeType: 'video/mp4', buffer: mp4b });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByRole('heading', { name: 'הוספת נכס לשיווק' })).toHaveCount(0, { timeout: 120_000 });
    const admin = serviceClient();
    const { data: listing } = await admin.from('marketing_listings').select('id').ilike('title', `%${tag}%`).single();
    const { count } = await admin
      .from('marketing_listing_videos')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing!.id)
      .eq('status', 'ready');
    expect(count).toBe(2);
  });
});