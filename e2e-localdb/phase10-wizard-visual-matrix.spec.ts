import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { evidencePath } from './evidence';
import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';
import {
  applyTheme,
  captureWizardSteps,
  openNewMarketingWizard,
} from './wizard-visual-helpers';

const OUT = join(process.cwd(), evidencePath('phase10', 'matrix'));

test.describe('Marketing wizard visual matrix (7 steps)', () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  test('residential create flow screenshots', async ({ page }, testInfo) => {
    const tag = testInfo.project.name || 'localdb-chromium';
    const theme = tag.includes('dark') ? 'dark' : 'light';
    await applyTheme(page, theme);
    const broker = await createUser('broker', `vis-${suffix()}`);
    await loginViaUi(page, broker.email);
    await openNewMarketingWizard(page);
    await captureWizardSteps(page, {
      title: `ויזואלי ${tag}`,
      city: 'תל אביב',
      price: '2500000',
      outDir: OUT,
      tag: `${tag}-residential`,
      withVideo: !tag.includes('novideo'),
    });
  });

  test('commercial store flow screenshots', async ({ page }, testInfo) => {
    test.skip(
      !testInfo.project.name.includes('desktop'),
      'commercial matrix on desktop chromium/webkit only',
    );
    const tag = testInfo.project.name;
    await applyTheme(page, 'light');
    const broker = await createUser('broker', `com-${suffix()}`);
    await loginViaUi(page, broker.email);
    await openNewMarketingWizard(page);
    await captureWizardSteps(page, {
      title: `חנות ${tag}`,
      city: 'נתניה',
      price: '12000',
      status: 'for_rent',
      subtype: 'store',
      commercial: true,
      outDir: OUT,
      tag: `${tag}-commercial-store`,
      withVideo: true,
    });
  });

  test('edit existing listing screenshots', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith('desktop-light'), 'edit flow per desktop light project');
    const tag = 'chromium-desktop-light-edit';
    await applyTheme(page, 'light');
    const admin = serviceClient();
    const broker = await createUser('broker', `edit-${suffix()}`);
    const title = `עריכה ויזואלית ${suffix()}`;
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title,
        address: 'רח 1',
        city: 'חיפה',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1_900_000,
        visibility: 'private',
        featured: false,
        status: 'for_sale',
        managed_meta: { portfolioRole: 'marketing_standalone' },
      })
      .select('id')
      .single();
    const { data: listing } = await admin
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        listing_type: 'sale',
        title,
        lifecycle_status: 'draft',
        marketing_city: 'חיפה',
        asking_price: 1_900_000,
        created_by: broker.id,
        attributes: { schemaVersion: 1, subtype: 'apartment', amenities: {} },
      })
      .select('id')
      .single();

    await loginViaUi(page, broker.email);
    await page.goto('/broker/marketing-listings');
    await page.getByRole('button', { name: 'עריכת מודעה' }).first().click();
    await expect(page.getByText('עריכת מודעה לשיווק')).toBeVisible();
    await page.screenshot({ path: join(OUT, `${tag}-step-deal.png`), fullPage: true });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.screenshot({ path: join(OUT, `${tag}-step-location.png`), fullPage: true });
    void listing;
  });
});