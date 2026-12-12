import { expect, test, type Page } from '@playwright/test';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import { applyTheme } from './wizard-visual-helpers';

const PHASE = process.env.AUDIT_PHASE === 'before' ? 'before' : 'after';
const OUT = evidencePath('audit', PHASE, 'property-nav');
const WIDTHS = [320, 375, 430] as const;
const PRIMARY = [
  ['סקירה', null],
  ['יחידות', 'units'],
  ['שוכרים', 'tenants'],
  ['חוזים', 'leases'],
  ['תשלומים', 'payments'],
  ['מסמכים', 'documents'],
] as const;
const MORE = [
  ['תחזוקה', 'maintenance'],
  ['פעילות', 'activity'],
  ['משימות', 'tasks'],
] as const;

test.describe.serial('Property mobile navigation — one property-level system (Supabase Local)', () => {
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';

  test.beforeAll(async () => {
    broker = await createUser('broker', `pnav-${suffix()}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: 'בניין ניווט נייד',
        address: 'רחוב הניווט 5',
        city: 'חיפה',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    propertyId = prop!.id;
    const { error: unitError } = await admin
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: broker.id, unit_number: '1', unit_status: 'occupied', monthly_rent: 3000 });
    expect(unitError).toBeNull();
  });

  async function open(page: Page, width: number, query = '') {
    await page.setViewportSize({ width, height: 760 });
    await page.goto(`/broker/properties/${propertyId}${query}`);
    await expect(page.getByRole('navigation', { name: 'ניווט נכס' })).toBeVisible();
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`screenshots ${theme} 320–430px`, async ({ page }) => {
      await applyTheme(page, theme);
      await loginViaUi(page, broker.email);
      for (const width of WIDTHS) {
        await open(page, width);
        await page.screenshot({ path: `${OUT}/${theme}-${width}.png` });
        await open(page, width, '?tab=tenants');
        await expect(page.locator('main .animate-spin')).toHaveCount(0);
        await page.screenshot({ path: `${OUT}/${theme}-${width}-tenants.png` });
      }
      await open(page, 320);
      await page.locator('main').getByRole('button', { name: 'עוד' }).click();
      await page.screenshot({ path: `${OUT}/${theme}-320-more-open.png` });
    });
  }

  test('bottom bar stays app navigation; property sections live only in the property nav', async ({ page }) => {
    test.skip(PHASE === 'before', 'assertions describe the fixed behaviour');
    await loginViaUi(page, broker.email);
    for (const width of WIDTHS) {
      await open(page, width);
      const appNav = page.getByRole('navigation', { name: 'ניווט ראשי' });
      await expect(appNav).toBeVisible();
      await expect(appNav.getByRole('link', { name: 'נכסים' })).toHaveAttribute('aria-current', 'page');
      await expect(appNav.locator(`a[href*="/broker/properties/${propertyId}"]`)).toHaveCount(0);
      const sectionLink = page.locator(`a[href="/broker/properties/${propertyId}?tab=units"]`);
      const navsWithSections = page.getByRole('navigation').filter({ has: sectionLink });
      await expect(navsWithSections).toHaveCount(1);
      await expect(navsWithSections).toHaveAccessibleName('ניווט נכס');
      expect(
        await page.locator('nav').evaluateAll((navs) =>
          navs.filter((n) => n.closest('[aria-hidden="true"]') && !n.closest('[inert]')).length,
        ),
        'hidden drawer navigation must not be keyboard-reachable',
      ).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    }
  });

  test('overview cards are not nested three frames deep at 320px', async ({ page }) => {
    test.skip(PHASE === 'before', 'assertions describe the fixed behaviour');
    await loginViaUi(page, broker.email);
    await open(page, 320);
    const text = page.getByText('אין חריגות פתוחות');
    await expect(text).toBeVisible();
    const layout = await text.evaluate((el) => {
      let frames = 0;
      for (let n = el.parentElement; n && n.tagName !== 'MAIN'; n = n.parentElement) {
        const s = getComputedStyle(n);
        const framed = parseFloat(s.borderTopWidth) > 0 && s.borderTopColor !== 'rgba(0, 0, 0, 0)' && parseFloat(s.paddingTop) > 0;
        if (framed) frames++;
      }
      return { frames, width: el.getBoundingClientRect().width };
    });
    expect(layout.frames, 'framed ancestors around the overview status text').toBeLessThanOrEqual(1);
    expect(layout.width).toBeGreaterThanOrEqual(220);
    await page.screenshot({ path: `${OUT}/overview-nesting-320.png` });
  });

  test('every property section is reachable with a clear active state at 320px', async ({ page }) => {
    test.skip(PHASE === 'before', 'assertions describe the fixed behaviour');
    await loginViaUi(page, broker.email);
    for (const tab of ['tenants', 'leases']) {
      await open(page, 320, `?tab=${tab}`);
      await expect(page.locator('header h1').first(), `direct ${tab}: header keeps the property title`).toHaveText(
        'בניין ניווט נייד',
      );
    }
    await open(page, 320);
    const propertyNav = page.getByRole('navigation', { name: 'ניווט נכס' });

    for (const [label, tab] of PRIMARY) {
      const link = propertyNav.getByRole('link', { name: label });
      await link.click();
      if (tab) await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
      else await expect(page).toHaveURL(new RegExp(`/broker/properties/${propertyId}$`));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(link).toBeInViewport();
      await expect(page.locator('header h1').first(), `${label}: header keeps the property title`).toHaveText(
        'בניין ניווט נייד',
      );
      const box = await link.boundingBox();
      expect(box!.height, `${label} touch target`).toBeGreaterThanOrEqual(44);
    }

    const more = page.locator('main').getByRole('button', { name: 'עוד' });
    for (const [label, tab] of MORE) {
      await more.click();
      const item = page.getByRole('menuitem', { name: label });
      expect((await item.boundingBox())!.height, `${label} touch target`).toBeGreaterThanOrEqual(44);
      await item.click();
      await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
      await expect(page.getByRole('menu')).toHaveCount(0);
      await expect(more).toHaveAttribute('data-active', 'true');
    }

    await more.click();
    await expect(page.getByRole('menuitem', { name: 'הסכמי חתימה' })).toHaveAttribute(
      'href',
      `/broker/agreements?property=${propertyId}`,
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(more).toBeFocused();
  });
});
