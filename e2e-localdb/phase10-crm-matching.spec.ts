import { expect, test } from '@playwright/test';
import { seedDemandClient, seedPublishedListing } from './crm-matching-helpers';
import { anonClient, createUser, loginViaUi, PASSWORD, serviceClient, suffix } from './helpers';

async function openClientOffersTab(page: import('@playwright/test').Page, clientName: string) {
  await page.goto('/broker/clients');
  await page.getByText(clientName).first().click();
  await page.getByRole('tab', { name: 'נכסים מוצעים' }).click();
}

test.describe('Phase 10 Wave C — CRM client listing match', () => {
  test.setTimeout(180_000);

  test('match explain, offer UI→DB, cross-broker offer denied', async ({ page }) => {
    const tag = suffix();
    const brokerA = await createUser('broker', `cma-${tag}`);
    const brokerB = await createUser('broker', `cmb-${tag}`);
    const admin = serviceClient();
    const { title, listingId } = await seedPublishedListing(admin, brokerA.id, tag);
    const { clientId, clientName } = await seedDemandClient(admin, brokerA.id, tag);

    await loginViaUi(page, brokerA.email);
    await openClientOffersTab(page, clientName);
    await expect(page.getByRole('link', { name: title })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('התאמה טובה', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/\d+%/)).toHaveCount(0);

    await page.getByRole('button', { name: 'סימון כהוצע' }).click();
    await expect
      .poll(
        async () => {
          const { count } = await admin
            .from('client_listing_offers')
            .select('id', { count: 'exact', head: true })
            .eq('client_id', clientId)
            .eq('listing_id', listingId);
          return count ?? 0;
        },
        { timeout: 15_000 },
      )
      .toBe(1);

    const siB = await anonClient().auth.signInWithPassword({ email: brokerB.email, password: PASSWORD });
    expect(siB.error).toBeNull();
    const secondOffer = await anonClient()
      .from('client_listing_offers')
      .upsert(
        { client_id: clientId, listing_id: listingId, broker_id: brokerB.id, status: 'offered' },
        { onConflict: 'client_id,listing_id' },
      )
      .select('id');
    expect(secondOffer.error || (secondOffer.data ?? []).length === 0).toBeTruthy();
  });

  test('offers and preferences persist after reload and re-login', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `pers-${tag}`);
    const admin = serviceClient();
    const { title, listingId } = await seedPublishedListing(admin, broker.id, `p-${tag}`);
    const { clientId, clientName } = await seedDemandClient(admin, broker.id, `p-${tag}`, {
      listingSearchScope: 'mine',
    });

    await loginViaUi(page, broker.email);
    await openClientOffersTab(page, clientName);
    await page.getByRole('button', { name: 'סימון כהוצע' }).click();
    await expect(page.getByText('הוצע ללקוח')).toBeVisible({ timeout: 10_000 });

    await page.reload();
    await openClientOffersTab(page, clientName);
    await expect(page.getByText('הוצע ללקוח')).toBeVisible();

    await loginViaUi(page, broker.email, { resetSession: true });
    await openClientOffersTab(page, clientName);
    await expect(page.getByText('הוצע ללקוח')).toBeVisible();

    const { data: prefs } = await admin.from('clients').select('matching_preferences').eq('id', clientId).single();
    expect((prefs?.matching_preferences as { listingSearchScope?: string })?.listingSearchScope).toBe('mine');
    const { count } = await admin
      .from('client_listing_offers')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .eq('listing_id', listingId);
    expect(count).toBe(1);
    await expect(page.getByRole('link', { name: title })).toBeVisible();
  });

  test('marketplace scope shows another broker public listing only', async ({ page }) => {
    const tag = suffix();
    const brokerA = await createUser('broker', `mkt-${tag}`);
    const brokerB = await createUser('broker', `mktb-${tag}`);
    const admin = serviceClient();
    await seedPublishedListing(admin, brokerA.id, `own-${tag}`, { title: `שלי ${tag}` });
    const { title: otherTitle } = await seedPublishedListing(admin, brokerB.id, `oth-${tag}`, {
      title: `ציבורי ${tag}`,
    });
    const { clientName } = await seedDemandClient(admin, brokerA.id, `mkt-${tag}`, {
      listingSearchScope: 'marketplace',
    });

    await loginViaUi(page, brokerA.email);
    await openClientOffersTab(page, clientName);
    await expect(page.getByRole('link', { name: otherTitle })).toBeVisible({ timeout: 20_000 });
    await page.getByLabel('היקף חיפוש התאמות').selectOption('mine');
    await expect(page.getByRole('link', { name: otherTitle })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole('link', { name: `שלי ${tag}` })).toBeVisible();
  });

  test('duplicate mark offered keeps single row', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `dup-${tag}`);
    const admin = serviceClient();
    const { listingId } = await seedPublishedListing(admin, broker.id, tag);
    const { clientId, clientName } = await seedDemandClient(admin, broker.id, tag);

    await loginViaUi(page, broker.email);
    await openClientOffersTab(page, clientName);
    await page.getByRole('button', { name: 'סימון כהוצע' }).click();
    await expect(page.getByText('הוצע ללקוח')).toBeVisible();
    await recordSecondMarkViaDb(admin, clientId, listingId, broker.id);
    const { count } = await admin
      .from('client_listing_offers')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .eq('listing_id', listingId);
    expect(count).toBe(1);
  });

  test('required amenity excludes listing; missing amenity shows unknown not hard gap', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `am-${tag}`);
    const admin = serviceClient();
    await seedPublishedListing(admin, broker.id, `noel-${tag}`, {
      title: `ללא מעלית ${tag}`,
      elevator: false,
    });
    const { clientName: strictName } = await seedDemandClient(admin, broker.id, `strict-${tag}`, {
      requiredAmenities: ['elevator'],
    });
    const { clientName: looseName } = await seedDemandClient(admin, broker.id, `loose-${tag}`, {});

    await loginViaUi(page, broker.email);
    await openClientOffersTab(page, strictName);
    await expect(page.getByRole('link', { name: `ללא מעלית ${tag}` })).toHaveCount(0);

    await page.goto('/broker/clients');
    await page.getByText(looseName).first().click();
    await page.getByRole('tab', { name: 'נכסים מוצעים' }).click();
    await expect(page.getByRole('link', { name: `ללא מעלית ${tag}` })).toBeVisible();
    await expect(page.getByText(/מידע חסר/).first()).toBeVisible();
  });

  test('paused and sold listings excluded from matches', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `lc-${tag}`);
    const admin = serviceClient();
    await seedPublishedListing(admin, broker.id, `paused-${tag}`, {
      title: `מושהה ${tag}`,
      lifecycle: 'paused',
    });
    await seedPublishedListing(admin, broker.id, `sold-${tag}`, {
      title: `נמכר ${tag}`,
      lifecycle: 'sold',
    });
    const { clientName } = await seedDemandClient(admin, broker.id, `lc-${tag}`, { listingSearchScope: 'mine' });

    await loginViaUi(page, broker.email);
    await openClientOffersTab(page, clientName);
    await expect(page.getByRole('link', { name: `מושהה ${tag}` })).toHaveCount(0);
    await expect(page.getByRole('link', { name: `נמכר ${tag}` })).toHaveCount(0);

    const { clientName: mName } = await seedDemandClient(admin, broker.id, `mkt2-${tag}`, {
      listingSearchScope: 'marketplace',
    });
    await page.goto('/broker/clients');
    await page.getByText(mName).first().click();
    await page.getByRole('tab', { name: 'נכסים מוצעים' }).click();
    await expect(page.getByRole('link', { name: `נמכר ${tag}` })).toHaveCount(0);
  });

  test('WhatsApp opens manual compose without auto send API', async ({ page, context }) => {
    const tag = suffix();
    const broker = await createUser('broker', `wa-${tag}`);
    const admin = serviceClient();
    const { title } = await seedPublishedListing(admin, broker.id, tag);
    const { clientName } = await seedDemandClient(admin, broker.id, tag);

    await loginViaUi(page, broker.email);
    await openClientOffersTab(page, clientName);

    const popupPromise = context.waitForEvent('page');
    await page.getByRole('button', { name: 'WhatsApp' }).first().click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    expect(popup.url()).toMatch(/whatsapp\.com/);
    expect(decodeURIComponent(popup.url())).toContain('/market/listing/');
    await popup.close();

    const apiPosts = await page.evaluate(() => {
      return (window as unknown as { __waAutoSent?: boolean }).__waAutoSent ?? false;
    });
    expect(apiPosts).toBe(false);
  });

  test('broker cannot read another broker client offers', async () => {
    const tag = suffix();
    const brokerA = await createUser('broker', `iso-a-${tag}`);
    const brokerB = await createUser('broker', `iso-b-${tag}`);
    const admin = serviceClient();
    const { listingId } = await seedPublishedListing(admin, brokerA.id, tag);
    const { clientId } = await seedDemandClient(admin, brokerA.id, tag);
    await admin.from('client_listing_offers').insert({
      client_id: clientId,
      listing_id: listingId,
      broker_id: brokerA.id,
      status: 'offered',
    });

    await anonClient().auth.signInWithPassword({ email: brokerB.email, password: PASSWORD });
    const peek = await anonClient()
      .from('client_listing_offers')
      .select('id')
      .eq('client_id', clientId);
    expect(peek.error || (peek.data ?? []).length === 0).toBeTruthy();
  });
});

async function recordSecondMarkViaDb(
  admin: ReturnType<typeof serviceClient>,
  clientId: string,
  listingId: string,
  brokerId: string,
) {
  await admin.from('client_listing_offers').upsert(
    {
      client_id: clientId,
      listing_id: listingId,
      broker_id: brokerId,
      status: 'offered',
    },
    { onConflict: 'client_id,listing_id' },
  );
}