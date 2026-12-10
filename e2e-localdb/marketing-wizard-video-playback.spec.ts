import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, serviceClient, suffix } from './helpers';

const FIXTURE_MP4 = join(process.cwd(), 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');

async function walkToVideoStep(page: import('@playwright/test').Page, title: string) {
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
  await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible();
  await page.locator('select').nth(0).selectOption('for_rent');
  await page.getByLabel(/כותרת המודעה/).fill(title);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/^עיר/).fill('רמת גן');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/שכירות חודשית|מחיר מבוקש/).fill('9200');
  await page.getByRole('button', { name: 'המשך' }).click();
  const imgInput = page.locator('input[type="file"][accept*="image"]').first();
  await imgInput.setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: pngBuffer(),
  });
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByText('סרטוני נכס')).toBeVisible({ timeout: 15_000 });
}

test.describe('Wizard → public video playback & Reels', () => {
  test.setTimeout(240_000);
  test('upload, publish, play on listing and appear on reels', async ({ page }, testInfo) => {
    const isWebkit = testInfo.project.name === 'webkit';
    const readyTimeout = isWebkit ? 120_000 : 60_000;
    const tag = suffix();
    const broker = await createUser('broker', `play-${tag}`);
    const admin = serviceClient();
    const title = `ניגון ${tag}`;
    const mp4 = readFileSync(FIXTURE_MP4);

    await loginViaUi(page, broker.email);
    await walkToVideoStep(page, title);
    await page.locator('input[type="file"][accept*="video"]').first().setInputFiles({
      name: 'reel-vertical.mp4',
      mimeType: 'video/mp4',
      buffer: mp4,
    });
    const dialog = page.getByRole('dialog', { name: /הוספת נכס לשיווק|עריכת מודעה/ });
    await expect(dialog.getByRole('textbox', { name: 'כותרת הסרטון' })).toHaveValue(/reel-vertical/i, {
      timeout: 60_000,
    });
    await dialog.getByRole('checkbox', { name: 'הצג בפיד Reels' }).check();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 90_000 });

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.lifecycle_status).toBe('published');

    await expect
      .poll(
        async () => {
          const { data } = await admin
            .from('marketing_listing_videos')
            .select('status, reel_primary')
            .eq('listing_id', listing!.id);
          return (data ?? []).some((r) => r.status === 'ready' && r.reel_primary);
        },
        { timeout: readyTimeout },
      )
      .toBeTruthy();

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
    const nextBtn = page.getByRole('button', { name: 'הבא' });
    if (await nextBtn.isVisible().catch(() => false)) await nextBtn.click();
    const video = page.locator('video').first();
    await expect(video).toBeVisible({ timeout: 20_000 });
    await video.evaluate((el) => {
      const v = el as HTMLVideoElement;
      v.muted = true;
      void v.play();
    });
    await expect
      .poll(async () => video.evaluate((el) => (el as HTMLVideoElement).currentTime), {
        timeout: isWebkit ? 30_000 : 15_000,
      })
      .toBeGreaterThan(0.1);

    await page.goto('/reels');
    await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 25_000 });
  });
});