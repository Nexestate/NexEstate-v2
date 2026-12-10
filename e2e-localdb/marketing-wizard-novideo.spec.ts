import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, serviceClient, suffix } from './helpers';

test.describe('Marketing wizard without video flag', () => {
  test('six steps — create, save draft, publish without video', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `novid-${tag}`);
    const admin = serviceClient();
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
    await expect(page.getByText('הוספת נכס לשיווק')).toBeVisible();
    await expect(page.getByText('סרטונים')).toHaveCount(0);

    const title = `ללא וידאו ${tag}`;
    await page.getByLabel(/כותרת המודעה/).fill(title);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/^עיר/).fill('אשקלון');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/מחיר מבוקש/).fill('1750000');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.locator('input[type="file"][accept*="image"]').first().setInputFiles({
      name: 'a.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByRole('button', { name: 'פרסום מודעה' })).toBeVisible();
    await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
    await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });

    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'עריכת מודעה' }).first().click();
    for (let i = 0; i < 6; i++) {
      const next = page.getByRole('button', { name: 'המשך' });
      if (!(await next.isVisible().catch(() => false))) break;
      await next.click();
    }
    await page.getByRole('button', { name: 'פרסום מודעה' }).click();
    await expect(page.getByText('marketing_listing_target_immutable')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /הוספת נכס לשיווק|עריכת מודעה לשיווק/ })).toHaveCount(
      0,
      { timeout: 60_000 },
    );

    const { data: listing } = await admin
      .from('marketing_listings')
      .select('id, lifecycle_status')
      .ilike('title', `%${tag}%`)
      .single();
    expect(listing?.lifecycle_status).toBe('published');
    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByText(title)).toBeVisible();
  });
});