import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import { seedMarketingListingWithImages } from './videoStudioSeed';

test.describe('Video Studio — storage-backed gallery workflow', () => {
  test('select, reorder, remove slides without mutating listing gallery rows', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vsgal-${tag}`);
    const title = `גלריה VS ${tag}`;
    const { listingId, imageRowCount } = await seedMarketingListingWithImages(broker.id, title, 2);
    const admin = serviceClient();

    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 25_000 });

    await page.locator('select').selectOption(listingId);
    await expect(page.locator('.grid.grid-cols-3 button img')).toHaveCount(2, { timeout: 20_000 });

    const thumbs = page.locator('.grid.grid-cols-3 button');
    await thumbs.nth(0).click();
    await thumbs.nth(1).click();
    await page.getByRole('button', { name: /הוספת 2 תמונות לרצף/ }).click();
    await expect(page.getByText('שקף 1')).toBeVisible();
    await expect(page.getByText('שקף 2')).toBeVisible();

    const firstRow = page.getByRole('listitem').filter({ hasText: 'שקף 1' });
    const secondRow = page.getByRole('listitem').filter({ hasText: 'שקף 2' });
    const firstSrcBefore = await firstRow.locator('img').getAttribute('src');
    const secondSrcBefore = await secondRow.locator('img').getAttribute('src');
    await firstRow.getByRole('button', { name: 'הורד' }).click();
    await expect(firstRow.locator('img')).toHaveAttribute('src', secondSrcBefore!);
    await expect(secondRow.locator('img')).toHaveAttribute('src', firstSrcBefore!);

    await page.getByRole('button', { name: 'הסר' }).first().click();
    await page.getByRole('button', { name: 'הסר' }).first().click();
    await expect(page.getByRole('listitem').filter({ hasText: 'שקף 1' })).toHaveCount(0);

    const { count } = await admin
      .from('marketing_listing_images')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listingId);
    expect(count).toBe(imageRowCount);
  });
});