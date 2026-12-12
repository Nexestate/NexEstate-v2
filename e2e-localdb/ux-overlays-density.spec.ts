import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const OUT = evidencePath('audit', 'after', 'ux');

test.describe.serial('UX — overlay stacking and 320px density (Supabase Local)', () => {
  const tag = suffix();
  const alpha = tag.replace(/[0-9]/g, (d) => 'ghijklmnop'[Number(d)]);
  const admin = serviceClient();
  const tenantName = `שוכרת שכבות ${alpha}`;
  let broker: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';

  test.beforeAll(async () => {
    mkdirSync(OUT, { recursive: true });
    broker = await createUser('broker', `ux-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `בניין שכבות ${alpha}`,
        address: 'רחוב השכבות 3',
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
    if (error) throw error;
    propertyId = prop.id;
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: broker.id, unit_number: '1', unit_status: 'occupied', monthly_rent: 3000 })
      .select('id')
      .single();
    const { data: t } = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, broker_id: broker.id, full_name: tenantName })
      .select('id')
      .single();
    const year = new Date().getFullYear();
    await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unit!.id,
      tenant_id: t!.id,
      manager_id: broker.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      monthly_rent: 3000,
      is_active: true,
    });
  });

  test('edit panel opens above tenant details; Escape closes only the top layer', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder(/חיפוש שוכר/).fill(alpha);
    await page.getByText(tenantName).locator('visible=true').first().click();
    const details = page.getByRole('dialog', { name: 'פרטי שוכר' });
    await details.getByRole('button', { name: 'עריכה' }).click();
    const edit = page.getByRole('dialog', { name: 'עריכת שוכר' });
    const phone = edit.getByLabel('טלפון');
    await phone.click();
    await phone.fill('0501112233');
    await expect(phone).toHaveValue('0501112233');
    await page.screenshot({ path: `${OUT}/edit-over-details-1280.png` });

    await page.keyboard.press('Escape');
    await expect(edit).toHaveCount(0);
    await expect(details).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(details).toHaveCount(0);
  });

  test('320px: stat card labels and page titles are not cut to a few letters', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await loginViaUi(page, broker.email);
    for (const [route, name] of [
      ['/broker/leases', 'leases'],
      ['/broker/tenants', 'tenants'],
      [`/broker/properties/${propertyId}`, 'property'],
    ] as const) {
      await page.goto(route);
      const title = page.locator('header h1').first();
      await expect(title).toBeVisible();
      expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const clipped = await page.$$eval('main .text-meta.line-clamp-2', (els) =>
        els.filter((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
      );
      expect(clipped, `${name}: clipped stat labels`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${OUT}/${name}-320.png` });
    }
  });

  test('fixed long property title wraps inside the header at 320–430px', async ({ page }) => {
    const longTitle = 'מתחם מגורים ומסחר בהתחדשות־עירונית רחובות NEXESTATELONGUNBROKENTITLEFIXTURE0123456';
    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: longTitle,
        address: 'רחוב הכותרות 1',
        city: 'רחובות',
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
    expect(prop?.id).toBeTruthy();

    await loginViaUi(page, broker.email);
    for (const width of [320, 375, 430]) {
      await page.setViewportSize({ width, height: 760 });
      await page.goto(`/broker/properties/${prop!.id}`);
      const title = page.locator('header h1').first();
      await expect(title).toHaveAttribute('title', longTitle);
      const box = await title.evaluate((el) => ({
        overflowX: el.scrollWidth - el.clientWidth,
        right: el.getBoundingClientRect().right,
        left: el.getBoundingClientRect().left,
      }));
      expect(box.overflowX, `${width}px: title overflows its box`).toBeLessThanOrEqual(1);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width + 1);
      const crumbsOutside = await page.$$eval('nav[aria-label="פירורי לחם"] span, nav[aria-label="פירורי לחם"] a', (els, w) =>
        els.filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < -1 || r.right > w + 1 || el.scrollWidth > el.clientWidth + 1;
        }).map((el) => el.textContent?.slice(0, 40)),
      width);
      expect(crumbsOutside, `${width}px: breadcrumb clipped`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${OUT}/long-title-${width}.png` });
    }
  });
});
