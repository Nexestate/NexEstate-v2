import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeAuditScreenshot } from './auditScreenshot';
import { evidencePath } from './evidence';
import { createUser, loginViaUi, promoteLocalAdmin, serviceClient, suffix } from './helpers';
import { seedDemandClient, seedPublishedListing } from './crm-matching-helpers';

/**
 * Global UX audit: every reachable route per role, screenshot + overflow probe.
 * Output: docs/screenshots/audit/<phase>/<role>/<file>-<width>.png and findings JSON.
 * Synthetic local data only.
 */
const PHASE = process.env.AUDIT_PHASE || 'before';
const OUT = join(process.cwd(), evidencePath('audit', PHASE));
const WIDTHS = (process.env.AUDIT_WIDTHS || '390,1440').split(',').map(Number);

type Finding = { role: string; route: string; width: number; pageOverflowPx: number; clipped: string[]; console: string[] };
const findings: Finding[] = [];

async function probeOverflow(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const pageOverflowPx = Math.max(0, doc.scrollWidth - doc.clientWidth);
    const vw = doc.clientWidth;
    const clipped: string[] = [];
    const all = Array.from(document.querySelectorAll<HTMLElement>('main button, main a, main [role=tab], main label, header button, nav a, nav button'));
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      let scroller: HTMLElement | null = el.parentElement;
      let insideScroller = false;
      while (scroller) {
        const cs = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(cs.overflowX)) { insideScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (insideScroller) continue;
      const outside = r.left < -1 || r.right > vw + 1;
      const textOverflow = el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible';
      if (outside || textOverflow) {
        clipped.push(`${el.tagName.toLowerCase()}:${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40)}${outside ? ' [off-viewport]' : ' [text-clipped]'}`);
      }
    }
    return { pageOverflowPx, clipped: clipped.slice(0, 15) };
  });
}

async function capture(page: Page, role: string, route: string, file: string) {
  const consoleErrors: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160));
  };
  const onResponse = (r: { status(): number; url(): string }) => {
    if (r.status() >= 400) consoleErrors.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
  };
  page.on('console', onConsole);
  page.on('response', onResponse);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto(route);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(600);
    const dir = join(OUT, role);
    mkdirSync(dir, { recursive: true });
    await writeAuditScreenshot(page, join(dir, `${file}-${width}.png`), width >= 800);
    const probe = await probeOverflow(page);
    findings.push({ role, route, width, ...probe, console: [...consoleErrors] });
    consoleErrors.length = 0;
  }
  page.off('console', onConsole);
  page.off('response', onResponse);
}

const BROKER_ROUTES: [string, string][] = [
  ['/broker', 'dashboard'],
  ['/broker/my-properties', 'my-properties'],
  ['/broker/marketing-listings', 'marketing-listings'],
  ['/broker/auctions', 'auctions'],
  ['/broker/notifications', 'notifications'],
  ['/broker/clients', 'clients'],
  ['/broker/leads', 'leads'],
  ['/broker/tasks', 'tasks'],
  ['/broker/agreements', 'agreements'],
  ['/broker/documents', 'documents'],
  ['/broker/properties', 'properties'],
  ['/broker/units', 'units'],
  ['/broker/tenants', 'tenants'],
  ['/broker/leases', 'leases'],
  ['/broker/payments', 'payments'],
  ['/broker/reports', 'reports'],
  ['/broker/profile', 'profile'],
  ['/broker/settings', 'settings'],
];

test.describe.configure({ mode: 'serial' });

test.describe('Global audit', () => {
  const tag = suffix();
  const admin = serviceClient();
  let brokerEmail = '';
  let propertyId = '';
  let slug = '';

  test.beforeAll(async () => {
    mkdirSync(OUT, { recursive: true });
    const broker = await createUser('broker', `audit-${tag}`);
    brokerEmail = broker.email;
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `בניין הדגמה ${tag}`,
        address: 'רחוב הרצל 10',
        city: 'תל אביב',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
      })
      .select('id')
      .single();
    propertyId = prop!.id;
    const { data: unit } = await admin
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: broker.id, unit_number: '4', unit_status: 'occupied', monthly_rent: 4500 })
      .select('id')
      .single();
    const { data: tenant } = await admin
      .from('tenants')
      .insert({ manager_id: broker.id, broker_id: broker.id, full_name: 'דנה כהן (סינתטי)', phone: '0500000000' })
      .select('id')
      .single();
    const year = new Date().getFullYear();
    await admin.from('leases').insert({
      property_id: propertyId,
      unit_id: unit!.id,
      tenant_id: tenant!.id,
      manager_id: broker.id,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      monthly_rent: 4500,
      include_vat: true,
      vat_rate: 18,
      monthly_rent_amount_basis: 'gross',
      is_active: true,
    });
    await seedPublishedListing(admin, broker.id, tag, { title: `דירת 4 חדרים ברמת אביב ${tag}` });
    await seedDemandClient(admin, broker.id, tag);
    await admin.from('leads').insert({ broker_id: broker.id, full_name: 'ליד סינתטי', phone: '0501111111', status: 'new', source: 'website' });
    await admin.from('tasks').insert({ broker_id: broker.id, title: 'לתאם ביקור בנכס', status: 'pending', priority: 'high' });
    slug = `audit-${tag}`;
    await admin.from('broker_public_profiles').insert({
      user_id: broker.id,
      slug,
      headline: 'מתווך נדל״ן מגורים במרכז',
      trade_name: 'משרד הדגמה',
      bio: 'מתווך עם ניסיון של 10 שנים בשוק המגורים.',
      is_published: true,
      published_at: new Date().toISOString(),
      show_active_listings: true,
    });
  });

  test.afterAll(() => {
    writeFileSync(join(OUT, 'findings.json'), JSON.stringify(findings, null, 2));
  });

  test('anonymous public', async ({ page }) => {
    for (const [route, file] of [
      ['/', 'landing'],
      ['/market', 'market'],
      ['/reels', 'reels'],
      [`/agent/${slug}`, 'agent-profile'],
      ['/agency/does-not-exist', 'agency-missing'],
      ['/auctions', 'auctions'],
      ['/login', 'login'],
      ['/register', 'register'],
      ['/forgot-password', 'forgot-password'],
      ['/sign/invalid-token', 'sign-invalid'],
      ['/terms', 'terms'],
    ] as const) {
      await capture(page, 'anon', route, file);
    }
  });

  test('broker routes', async ({ page }) => {
    await loginViaUi(page, brokerEmail);
    for (const [route, file] of BROKER_ROUTES) await capture(page, 'broker', route, file);
    for (const tab of ['overview', 'units', 'tenants', 'leases', 'payments', 'documents']) {
      await capture(page, 'broker', `/broker/properties/${propertyId}?tab=${tab}`, `property-${tab}`);
    }
  });

  test('broker settings tabs', async ({ page }) => {
    await loginViaUi(page, brokerEmail);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
      await page.goto('/broker/settings');
      for (const label of ['גבייה וחשבוניות', 'פרופיל שיווקי']) {
        const btn = page.getByRole('button', { name: label }).filter({ visible: true }).first();
        await btn.click();
        await page.waitForTimeout(800);
        const dir = join(OUT, 'broker');
        await writeAuditScreenshot(
          page,
          join(dir, `settings-${label === 'פרופיל שיווקי' ? 'public-profile' : 'billing'}-${width}.png`),
          true,
        );
      }
    }
  });

  test('russian-locale native file input repro', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'ru-RU', viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await loginViaUi(page, brokerEmail);
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).filter({ visible: true }).first().click();
    await page.waitForTimeout(800);
    mkdirSync(join(OUT, 'broker'), { recursive: true });
    await page.getByText('תמונת פרופיל').first().scrollIntoViewIfNeeded();
    await writeAuditScreenshot(page, join(OUT, 'broker', 'settings-public-profile-ru-locale-390.png'), false);
    await ctx.close();
  });

  test('admin routes', async ({ page }) => {
    const a = await createUser('buyer', `audit-adm-${tag}`);
    promoteLocalAdmin(a.id);
    await loginViaUi(page, a.email);
    await page.waitForURL(/\/admin/, { timeout: 15_000 }).catch(() => undefined);
    for (const [route, file] of [
      ['/admin', 'dashboard'],
      ['/admin/properties', 'properties'],
      ['/admin/users', 'users'],
      ['/admin/shares', 'shares'],
      ['/admin/support', 'support'],
      ['/admin/import', 'import'],
      ['/admin/pending', 'pending'],
      ['/admin/settings', 'settings'],
    ] as const) {
      await capture(page, 'admin', route, file);
    }
  });

  test('buyer routes', async ({ page }) => {
    const b = await createUser('buyer', `audit-buy-${tag}`);
    await loginViaUi(page, b.email);
    for (const [route, file] of [
      ['/buyer', 'dashboard'],
      ['/buyer/shared', 'shared'],
      ['/buyer/search', 'search'],
      ['/buyer/favorites', 'favorites'],
      ['/buyer/notifications', 'notifications'],
      ['/buyer/settings', 'settings'],
    ] as const) {
      await capture(page, 'buyer', route, file);
    }
  });
});
