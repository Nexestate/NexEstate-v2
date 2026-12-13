import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { evidencePath } from './evidence';

const PHASE = process.env.AUDIT_PHASE === 'before' ? 'before' : 'after';
const OUT = evidencePath('audit', PHASE, 'signing-wizard-mobile');
const WIDTHS = (process.env.AUDIT_WIDTHS ?? '320,360,390,430').split(',').map((w) => Number(w.trim()));

async function openBrokerageWizard(page: import('@playwright/test').Page) {
  await page.goto('/broker/agreements');
  await page.getByRole('button', { name: 'קישור חדש' }).click();
  return page.getByRole('dialog');
}

test.describe('brokerage signing wizard — compact mobile chrome', () => {
  for (const width of WIDTHS) {
    test(`@${width}px — evidence + layout (${PHASE})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.includes('webkit') === false && process.env.REQUIRE_WEBKIT === '1');
      await page.setViewportSize({ width, height: 844 });
      const broker = await createUser('broker', `swz-${width}-${suffix()}`);
      await loginViaUi(page, broker.email);
      const dialog = await openBrokerageWizard(page);
      const tag = `${width}-${PHASE}`;
      await page.screenshot({ path: `${OUT}/step1-${tag}.png`, fullPage: true });

      if (PHASE === 'before') {
        await expect(dialog.locator('ol[aria-label="שלבי תהליך"]')).toBeVisible();
        await expect(dialog.getByRole('combobox').first()).toBeVisible();
        return;
      }

      await expect(dialog.getByText(/שלב 1 מתוך 6/)).toBeVisible();
      await expect(dialog.getByRole('progressbar')).toBeVisible();
      const dealTypeSelect = dialog.getByRole('combobox').first();
      await expect(dealTypeSelect).toBeVisible();
      await expect(dialog.locator('ol[aria-label="שלבי תהליך"] > li')).toHaveCount(0);

      const step1Box = await dealTypeSelect.boundingBox();
      const indicator = dialog.getByText(/שלב 1 מתוך 6/);
      const indicatorBox = await indicator.boundingBox();
      expect(step1Box!.y - indicatorBox!.y).toBeLessThan(140);

      await dialog.getByRole('button', { name: /המשך|הבא/ }).click();
      await expect(dialog.getByText(/שלב 2 מתוך 6/)).toBeVisible();
      await page.screenshot({ path: `${OUT}/step2-${tag}.png`, fullPage: true });
    });
  }

  test('desktop keeps horizontal step rail (after)', async ({ page }) => {
    test.skip(PHASE === 'before');
    await page.setViewportSize({ width: 1280, height: 800 });
    const broker = await createUser('broker', `swz-d-${suffix()}`);
    await loginViaUi(page, broker.email);
    const dialog = await openBrokerageWizard(page);
    await expect(dialog.locator('ol[aria-label="שלבי תהליך"]')).toBeVisible();
    await expect(dialog.getByText(/שלב 1 מתוך 6/)).toHaveCount(0);
    await page.screenshot({ path: `${OUT}/desktop-rail-${PHASE}.png`, fullPage: true });
  });
});

test.describe('managed + marketing wizards — WizardStepChrome mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('managed wizard shows compact step line', async ({ page }) => {
    test.skip(PHASE === 'before');
    const broker = await createUser('broker', `mng-wiz-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/properties');
    await page.getByRole('button', { name: /הוספת נכס|נכס מנוהל/i }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/שלב 1 מתוך/)).toBeVisible();
    await expect(dialog.getByRole('progressbar')).toBeVisible();
    await expect(dialog.locator('ol[aria-label="שלבי תהליך"] > li')).toHaveCount(0);
    await page.screenshot({ path: `${OUT}/managed-step1-${PHASE}.png`, fullPage: true });
  });

  test('marketing wizard shows compact step line', async ({ page }) => {
    test.skip(PHASE === 'before');
    const broker = await createUser('broker', `mkt-wiz-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: /הוספת נכס|מודעה/i }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/שלב 1 מתוך/)).toBeVisible();
    await expect(dialog.getByRole('progressbar')).toBeVisible();
    await page.screenshot({ path: `${OUT}/marketing-step1-${PHASE}.png`, fullPage: true });
  });
});