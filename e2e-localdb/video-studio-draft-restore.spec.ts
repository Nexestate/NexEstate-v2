import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import { seedMarketingListingWithImages } from './videoStudioSeed';
const SESSION_DRAFT_KEY = 'nexestate-video-studio-draft-v2';

test.describe('Video Studio — draft slide restoration', () => {
  test('reload restores gallery slides, order and duration', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vsrest-${tag}`);
    const title = `שחזור טיוטה ${tag}`;
    const { listingId } = await seedMarketingListingWithImages(broker.id, title, 3);

    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 25_000 });

    await page.locator('select').selectOption(listingId);
    await expect(page.locator('.grid.grid-cols-3 button img')).toHaveCount(3, { timeout: 20_000 });
    const thumbs = page.locator('.grid.grid-cols-3 button');
    await thumbs.nth(0).click();
    await thumbs.nth(1).click();
    await thumbs.nth(2).click();
    await page.getByRole('button', { name: /הוספת 3 תמונות לרצף/ }).click();
    await expect(page.getByText('שקף 3')).toBeVisible();

    await page.getByRole('slider', { name: 'משך שקף 1' }).fill('4000');
    const firstRow = page.getByRole('listitem').filter({ hasText: 'שקף 1' });
    await page.waitForFunction(
      (key) => sessionStorage.getItem(key)?.includes('4000') ?? false,
      SESSION_DRAFT_KEY,
    );

    await page.reload();
    await expect(page.getByText('שקף 3')).toBeVisible({ timeout: 20_000 });
    await expect(firstRow.locator('input[type="range"]')).toHaveValue('4000');

    const raw = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_DRAFT_KEY);
    expect(raw).toContain('"kind":"gallery"');
    expect(raw ?? '').not.toContain('marketing-listing-images');
  });

  test('different broker does not inherit prior account draft', async ({ page }) => {
    const tag = suffix();
    const brokerA = await createUser('broker', `vsa-${tag}`);
    const brokerB = await createUser('broker', `vsb-${tag}`);
    const title = `בידוד ${tag}`;
    const { listingId } = await seedMarketingListingWithImages(brokerA.id, title, 1);

    await loginViaUi(page, brokerB.email);
    await page.goto('/broker/video-studio');
    await page.evaluate(
      ({ key, ownerId, lid }) => {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            version: 2,
            ownerUserId: ownerId,
            aspect: '9:16',
            template: 'residential',
            title: 'טיוטת A',
            description: '',
            priceLabel: '₪ 1',
            locationLabel: 'תל אביב',
            factsLine: '',
            contactLine: '050',
            logoUrl: null,
            listingId: lid,
            transitionMs: 400,
            slideRefs: [
              { id: 's1', durationMs: 2800, source: { kind: 'gallery', marketingImageId: 'ghost' } },
            ],
          }),
        );
      },
      { key: SESSION_DRAFT_KEY, ownerId: brokerA.id, lid: listingId },
    );
    await page.reload();
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('שקף 1')).toHaveCount(0);
    const raw = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_DRAFT_KEY);
    expect(raw ?? '').not.toContain(brokerA.id);
    expect(raw ?? '').not.toContain('ghost');
    if (raw) {
      const parsed = JSON.parse(raw) as { ownerUserId?: string; slideRefs?: unknown[] };
      expect(parsed.ownerUserId).not.toBe(brokerA.id);
      expect(parsed.slideRefs ?? []).toHaveLength(0);
    }
  });

  test('logout clears session draft refs', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vsout-${tag}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await page.locator('#vs-extra-images').setInputFiles({
      name: 'x.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(page.getByText('שקף 1')).toBeVisible();
    await page.getByRole('button', { name: 'התנתקות' }).click();
    await page.waitForURL(/\/login/);
    const raw = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_DRAFT_KEY);
    expect(raw).toBeNull();
  });
});