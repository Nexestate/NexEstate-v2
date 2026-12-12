import { expect, test, type Page } from '@playwright/test';
import { createUser, serviceClient, suffix } from './helpers';

async function jsonLdTypes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('script[type="application/ld+json"]')).flatMap((s) => {
      const data = JSON.parse(s.textContent || 'null');
      return (Array.isArray(data) ? data : [data]).map((d) => d?.['@type']);
    }),
  );
}

const canonical = (page: Page) =>
  page.evaluate(() => document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null);

test.describe('Wave F — public SEO metadata', () => {
  test('robots.txt is a real text file that blocks private areas', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/plain');
    const body = await res.text();
    expect(body).toContain('Disallow: /broker/');
    expect(body).toContain('Disallow: /sign/');
    expect(body).toContain('Sitemap: https://www.nexestate.co/sitemap.xml');
  });

  test('landing: Organization, WebSite and FAQPage structured data', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => jsonLdTypes(page)).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'FAQPage']));
    expect(await canonical(page)).toMatch(/\/$/);
    expect(await page.locator('footer a[href="#"]').count()).toBe(0);
  });

  test('listing: canonical + RealEstateListing without street address; cleared on navigation', async ({ page }) => {
    const admin = serviceClient();
    const tag = suffix();
    const broker = await createUser('broker', `seo-${tag}`);
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `SEO ${tag}`,
        address: 'רחוב סודי 99',
        city: 'נתניה',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'public',
        kind: 'apartment',
        status: 'for_sale',
      })
      .select('id')
      .single();
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: prop!.id, broker_id: broker.id, unit_number: `S${tag}`, unit_status: 'available' })
      .select('id')
      .single();
    const title = `דירת 4 חדרים ${tag}`;
    const { data: listing, error } = await broker.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'sale',
        lifecycle_status: 'published',
        title,
        marketing_city: 'נתניה',
        marketing_address: 'רחוב סודי 99',
        asking_price: 2_450_000,
      })
      .select('id')
      .single();
    expect(error).toBeNull();

    await page.goto(`/market/listing/${listing!.id}`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveTitle(new RegExp(`${title} \\| נתניה \\| NexEstate`));
    expect(await canonical(page)).toMatch(new RegExp(`/market/listing/${listing!.id}$`));
    const ld = await page.evaluate(() => document.getElementById('public-page-jsonld')?.textContent ?? '');
    const parsed = JSON.parse(ld);
    expect(parsed['@type']).toBe('RealEstateListing');
    expect(parsed.offers).toMatchObject({ price: 2450000, priceCurrency: 'ILS' });
    expect(ld).not.toContain('סודי');

    await page.getByRole('link', { name: /שוק נכסים/ }).first().click();
    await expect(page).toHaveURL(/\/market$/);
    expect(await page.locator('#public-page-jsonld').count()).toBe(0);
    expect((await canonical(page)) ?? '').not.toContain('/market/listing/');
  });

  test('signing page is noindex and never exposes its token as canonical', async ({ page }) => {
    await page.goto('/sign/not-a-real-token');
    await expect
      .poll(() => page.evaluate(() => document.querySelector('meta[name="robots"]')?.getAttribute('content')))
      .toBe('noindex, nofollow');
    expect(await canonical(page)).toBeNull();
  });
});
