import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { evidencePath } from './evidence';

const PHASE = process.env.AUDIT_PHASE === 'before' ? 'before' : 'after';
const OUT = evidencePath('audit', PHASE, 'signing-wizard-mobile');

test.describe('brokerage signing wizard — compact mobile chrome', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('step 1 shows compact indicator and deal fields without six faux buttons', async ({ page }) => {
    const broker = await createUser('broker', `swz-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'קישור חדש' }).click();
    const dialog = page.getByRole('dialog');

    await page.screenshot({ path: `${OUT}/step1-${PHASE}.png`, fullPage: true });

    await expect(dialog.getByText('שלב 1 מתוך 6 — סוג העסקה')).toBeVisible();
    await expect(dialog.getByRole('progressbar')).toBeVisible();
    const dealTypeSelect = dialog.getByRole('combobox').first();
    await expect(dealTypeSelect).toBeVisible();

    const fauxStepButtons = dialog.locator('ol[aria-label="שלבי תהליך"] > li');
    await expect(fauxStepButtons).toHaveCount(0);

    const step1Box = await dealTypeSelect.boundingBox();
    const indicator = dialog.getByText('שלב 1 מתוך 6 — סוג העסקה');
    const indicatorBox = await indicator.boundingBox();
    expect(step1Box!.y - indicatorBox!.y).toBeLessThan(120);

    await dialog.getByRole('button', { name: 'המשך' }).click();
    await expect(dialog.getByText('שלב 2 מתוך 6 — לקוח')).toBeVisible();
    await page.screenshot({ path: `${OUT}/step2-${PHASE}.png`, fullPage: true });
  });

  test('desktop keeps horizontal step rail', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const broker = await createUser('broker', `swz-d-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await page.getByRole('button', { name: 'קישור חדש' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('ol[aria-label="שלבי תהליך"]')).toBeVisible();
    await expect(dialog.getByText('שלב 1 מתוך 6 — סוג העסקה')).toHaveCount(0);
    await page.screenshot({ path: `${OUT}/desktop-rail-${PHASE}.png`, fullPage: true });
  });
});