import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

const STEPS = [
  'marketing-wizard-step-0-deal',
  'marketing-wizard-step-1-location',
  'marketing-wizard-step-2-attributes',
  'marketing-wizard-step-3-price',
  'marketing-wizard-step-4-images',
  'marketing-wizard-step-5-videos',
  'marketing-wizard-step-6-preview',
];

test.describe('Marketing wizard 7-step screenshots', () => {
  test('capture desktop steps', async ({ page }) => {
    const broker = await createUser('broker', `7s-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).click();

    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[0]}.png`, fullPage: true });
    await page.getByLabel(/כותרת המודעה/).fill('צילום שלבים');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[1]}.png`, fullPage: true });
    await page.getByLabel('עיר / יישוב *').fill('חיפה');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[2]}.png`, fullPage: true });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByLabel(/שכירות חודשית|מחיר מבוקש/).fill('2500000');
    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[3]}.png`, fullPage: true });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[4]}.png`, fullPage: true });
    await page.getByRole('button', { name: 'המשך' }).click();
    const onVideo = await page.getByText('סרטוני נכס').isVisible().catch(() => false);
    if (onVideo) {
      await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[5]}.png`, fullPage: true });
      await page.getByRole('button', { name: 'המשך' }).click();
    }
    await expect(page.getByRole('button', { name: 'פרסום מודעה' })).toBeVisible();
    await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[6]}.png`, fullPage: true });
  });

  if (process.env.VITE_ENABLE_MARKETING_VIDEO === 'true') {
    test('video + preview screenshots', async ({ page }) => {
      const broker = await createUser('broker', `7v-${suffix()}`);
      await loginViaUi(page, broker.email);
      await page.goto('/broker/marketing-listings');
      await page.getByRole('button', { name: 'מודעה חדשה' }).click();
      await page.getByLabel(/כותרת המודעה/).fill('וידאו');
      await page.getByRole('button', { name: 'המשך' }).click();
      await page.getByLabel('עיר / יישוב *').fill('חיפה');
      await page.getByRole('button', { name: 'המשך' }).click();
      await page.getByRole('button', { name: 'המשך' }).click();
      await page.getByLabel(/שכירות חודשית|מחיר מבוקש/).fill('100');
      await page.getByRole('button', { name: 'המשך' }).click();
      await page.getByRole('button', { name: 'המשך' }).click();
      await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[5]}.png`, fullPage: true });
      await page.getByRole('button', { name: 'המשך' }).click();
      await expect(page.getByRole('button', { name: 'פרסום מודעה' })).toBeVisible();
      await page.screenshot({ path: `docs/screenshots/phase10/${STEPS[6]}.png`, fullPage: true });
    });
  }
});