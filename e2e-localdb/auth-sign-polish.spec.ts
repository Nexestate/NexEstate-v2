import { expect, test } from '@playwright/test';
import { evidencePath } from './evidence';

const PHASE = process.env.AUDIT_PHASE ?? 'after';

test.describe('auth and signing dead ends at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('login form is above the fold; install banner follows it; email is LTR', async ({ page }) => {
    await page.goto('/login');
    const submit = page.getByRole('button', { name: 'התחבר', exact: true });
    await expect(submit).toBeVisible();
    await page.screenshot({ path: evidencePath('audit', PHASE, 'auth', 'login-390.png'), fullPage: true });

    const submitBox = await submit.boundingBox();
    expect(submitBox!.y + submitBox!.height).toBeLessThanOrEqual(844);

    const banner = page.getByText('הורד את אפליקציית NexEstate');
    if (await banner.isVisible()) {
      const bannerBox = await banner.boundingBox();
      expect(bannerBox!.y).toBeGreaterThan(submitBox!.y);
    }

    const email = page.getByLabel('דוא"ל');
    await email.fill('someone@example.com');
    const layout = await email.evaluate((el) => {
      const s = getComputedStyle(el);
      const icon = el.parentElement!.querySelector('svg')!.getBoundingClientRect();
      const input = el.getBoundingClientRect();
      return { direction: s.direction, textStart: input.left + parseFloat(s.paddingLeft), iconRight: icon.right };
    });
    expect(layout.direction).toBe('ltr');
    expect(layout.textStart).toBeGreaterThanOrEqual(layout.iconRight);
  });

  test('an invalid signing link explains what to do and links home', async ({ page }) => {
    await page.goto('/sign/not-a-real-token');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('פנו למתווך ששלח לכם את הקישור')).toBeVisible();
    await page.screenshot({ path: evidencePath('audit', PHASE, 'auth', 'sign-invalid-390.png'), fullPage: true });
    await page.getByRole('link', { name: 'לדף הבית של NexEstate' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
