import { expect, test, type Page } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

async function fillAndSaveDraft(page: Page, title: string) {
  await page.getByLabel(/כותרת המודעה/).fill(title);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/^עיר/).fill('חולון');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByLabel(/מחיר מבוקש|שכירות חודשית/).fill('1200000');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  const onVideo = await page.getByText('סרטוני נכס').isVisible().catch(() => false);
  if (onVideo) await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'שמירת טיוטה' }).click();
  await expect(page.getByText('הוספת נכס לשיווק')).toHaveCount(0, { timeout: 45_000 });
  await page.waitForTimeout(1000);
}

test.describe('Marketing wizard local draft isolation', () => {
  test('two brokers alternating on same browser do not share draft keys', async ({ page }) => {
    const tag = suffix();
    const a = await createUser('broker', `da-${tag}`);
    const b = await createUser('broker', `db-${tag}`);
    await loginViaUi(page, a.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
    await fillAndSaveDraft(page, `טיוטה א ${tag}`);

    await loginViaUi(page, b.email, { resetSession: true });
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
    await page.getByLabel(/כותרת המודעה/).fill(`טיוטה ב ${tag}`);
    await page.waitForTimeout(900);
    const titleVal = await page.getByLabel(/כותרת המודעה/).inputValue();
    expect(titleVal).toContain('טיוטה ב');
    expect(titleVal).not.toContain('טיוטה א');
  });
});