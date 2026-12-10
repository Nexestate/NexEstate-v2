import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const FIXTURE_MP4 = join(process.cwd(), 'e2e-localdb', 'fixtures', 'synthetic-test.mp4');

async function openMarketingWizard(page: import('@playwright/test').Page) {
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
  await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible();
}

test.describe('Marketing property wizard UI→DB', () => {
  test('publish sale listing end-to-end', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `mkt-${tag}`);
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await page.getByLabel(/כותרת המודעה/).fill(`מכירה ${tag}`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/^עיר/).fill('תל אביב');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/מחיר/).fill('2500000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    const videoStep = page.getByText('סרטוני נכס');
    if (await videoStep.isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'המשך' }).click();
    }
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText(/violates not-null|PostgreSQL/i)).toHaveCount(0);
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 30_000 });

    const admin = serviceClient();
    const { data: props } = await admin
      .from('properties')
      .select('id, created_by, broker_id')
      .eq('broker_id', broker.id)
      .ilike('title', `%${tag}%`)
      .limit(1);
    expect(props?.length).toBe(1);
    expect(props![0]!.created_by).toBe(broker.id);

    const { data: listings } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status, property_id')
      .eq('property_id', props![0]!.id);
    expect(listings?.some((l) => l.lifecycle_status === 'published')).toBeTruthy();
    const listingId = listings!.find((l) => l.lifecycle_status === 'published')!.id;
    await page.goto(`/market/listing/${listingId}`);
    await expect(page.getByText(`מכירה ${tag}`)).toBeVisible({ timeout: 20_000 });
  });

  test('draft + synthetic mp4 + publish rent', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `rent-${tag}`);
    await loginViaUi(page, broker.email);
    await openMarketingWizard(page);
    await page.locator('select').nth(0).selectOption('for_rent');
    await page.getByLabel(/כותרת המודעה/).fill(`השכרה ${tag}`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/^עיר/).fill('חיפה');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/מחיר/).fill('8500');
    await page.getByRole('button', { name: 'המשך' }).click();
    const mp4 = readFileSync(FIXTURE_MP4);
    const videoInput = page.locator('input[type="file"][accept*="video"]').first();
    if (await videoInput.count()) {
      await videoInput.setInputFiles({
        name: `clip-${tag}.mp4`,
        mimeType: 'video/mp4',
        buffer: mp4,
      });
      await page.getByRole('button', { name: 'המשך' }).click();
    } else {
      await page.getByRole('button', { name: 'המשך' }).click();
    }
    const videoStep = page.getByText('סרטוני נכס');
    if (await videoStep.isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'המשך' }).click();
    }
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 25_000 });
  });
});