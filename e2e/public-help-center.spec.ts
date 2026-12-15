import { expect, test } from '@playwright/test';

test.describe('public help center and visitor assistant', () => {
  test('עזרה למבקרים opens rendered help content (not blank)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'עזרה', exact: true }).click();
    await page.getByRole('menuitem', { name: 'עזרה למבקרים' }).click();
    await expect(page).toHaveURL(/\/help/);
    await expect(page.getByRole('heading', { level: 1, name: 'איך אפשר לעזור לכם?' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'שאלות נפוצות' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'תמיכה אישית למשתמשים רשומים' })).toBeVisible();
    const textLen = await page.locator('main').innerText().then((t) => t.trim().length);
    expect(textLen).toBeGreaterThan(80);
  });

  test('טופס פנייה מהירה opens in-assistant form without blank navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/help');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'העוזר הדיגיטלי', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('העוזר הדיגיטלי של NexEstate')).toBeVisible();
    await dialog.getByRole('button', { name: 'טופס פנייה מהירה' }).click();
    await expect(dialog.getByText('טופס פנייה מהירה')).toBeVisible();
    await expect(dialog.getByLabel(/שם מלא/)).toBeVisible();
    await expect(dialog.getByLabel(/דוא/)).toBeVisible();
    await expect(page).toHaveURL(/\/help/);
    await expect(page.getByRole('heading', { level: 1, name: 'איך אפשר לעזור לכם?' })).toBeVisible();
  });

  test('anonymous personal support CTA preserves login next destination', async ({ page }) => {
    await page.goto('/help#personal-support');
    await expect(page.getByRole('heading', { name: 'תמיכה אישית למשתמשים רשומים' })).toBeVisible();
    const loginLink = page.getByRole('link', { name: 'התחברות לתמיכה אישית' });
    await expect(loginLink).toBeVisible();
    await loginLink.click();
    await expect(page).toHaveURL(/\/login\?next=/);
    expect(decodeURIComponent(page.url())).toMatch(/broker\/settings\?tab=support/);
  });

  test('authenticated demo user reaches broker support settings', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'nexestate-demo-user',
        JSON.stringify({
          id: 'demo-user-1',
          email: 'broker@nexestate.local',
          full_name: 'ברוקר בדיקה',
          phone: null,
          role: 'broker',
          company: 'NexEstate',
          license_number: null,
        }),
      );
    });
    await page.goto('/help#personal-support');
    await expect(page.getByRole('link', { name: 'מעבר לתמיכה בחשבון' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('link', { name: 'מעבר לתמיכה בחשבון' }).click();
    await expect(page).toHaveURL(/\/broker\/settings\?tab=support/);
    await expect(page.locator('main')).not.toBeEmpty();
  });

  test('footer מרכז התמיכה stays on public help for anonymous users', async ({ page }) => {
    await page.goto('/market');
    await page.getByRole('contentinfo').getByRole('link', { name: 'מרכז התמיכה' }).click();
    await expect(page).toHaveURL(/\/help/);
    await expect(page.getByRole('heading', { level: 1, name: 'איך אפשר לעזור לכם?' })).toBeVisible();
  });

  test('help page scroll resets on forward navigation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/help');
    await page.evaluate(() => {
      document.documentElement.style.minHeight = '4000px';
      window.scrollTo(0, 900);
    });
    await page.getByRole('link', { name: 'מעבר לטופס יצירת קשר' }).click();
    await expect(page).toHaveURL(/\/contact/);
    await page.waitForFunction(() => window.scrollY < 120);
  });
});
