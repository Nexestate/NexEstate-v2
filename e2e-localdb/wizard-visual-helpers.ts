import { expect, type Page } from '@playwright/test';

export const WIZARD_STEPS = [
  'deal',
  'location',
  'attributes',
  'price',
  'images',
  'videos',
  'preview',
] as const;

export async function applyTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => {
    localStorage.setItem('nexestate-theme', t);
    document.documentElement.classList.toggle('dark', t === 'dark');
  }, theme);
}

export async function openNewMarketingWizard(page: Page) {
  await page.goto('/broker/marketing-listings');
  await page.getByRole('button', { name: 'מודעה חדשה' }).first().click();
  await expect(page.getByText(/הוספת נכס לשיווק|עריכת מודעה לשיווק/)).toBeVisible();
}

export type WizardCaptureOpts = {
  title: string;
  city: string;
  price: string;
  status?: 'for_sale' | 'for_rent';
  subtype?: string;
  commercial?: boolean;
  outDir: string;
  tag: string;
  withVideo: boolean;
};

export async function captureWizardSteps(page: Page, opts: WizardCaptureOpts) {
  const { outDir, tag, withVideo } = opts;
  const shot = async (step: string) => {
    await page.screenshot({ path: `${outDir}/${tag}-step-${step}.png`, fullPage: true });
  };

  await shot(WIZARD_STEPS[0]);
  if (opts.status === 'for_rent') {
    await page.locator('select').nth(0).selectOption('for_rent');
  }
  if (opts.subtype) {
    await page.locator('select').nth(1).selectOption(opts.subtype);
  }
  await page.getByLabel(/כותרת המודעה/).fill(opts.title);
  await page.getByRole('button', { name: 'המשך' }).click();
  await shot(WIZARD_STEPS[1]);
  await page.getByLabel(/^עיר/).fill(opts.city);
  await page.getByRole('button', { name: 'המשך' }).click();
  await shot(WIZARD_STEPS[2]);
  if (opts.commercial) {
    await page.getByRole('button', { name: /מאפיינים מתקדמים/ }).click();
    await expect(page.getByLabel(/חזית למטרים|חדרי עבודה|שטח מסחרי/).first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'המשך' }).click();
  await shot(WIZARD_STEPS[3]);
  await page.getByLabel(/מחיר מבוקש|שכירות חודשית/).fill(opts.price);
  await page.getByRole('button', { name: 'המשך' }).click();
  await shot(WIZARD_STEPS[4]);
  await page.getByRole('button', { name: 'המשך' }).click();
  const onVideo = await page.getByText('סרטוני נכס').isVisible().catch(() => false);
  if (onVideo && withVideo) {
    await shot(WIZARD_STEPS[5]);
    await page.getByRole('button', { name: 'המשך' }).click();
  }
  await expect(page.getByRole('button', { name: 'פרסום מודעה' })).toBeVisible({ timeout: 15_000 });
  await shot(WIZARD_STEPS[6]);
}