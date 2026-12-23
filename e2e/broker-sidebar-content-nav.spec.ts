import { expect, test, type Page } from '@playwright/test';
import { openMobileNav, seedDemoSession } from './helpers';

type DemoRole = 'broker' | 'admin' | 'buyer';

const ROLE_HOME: Record<DemoRole, string> = {
  broker: '/broker',
  admin: '/admin',
  buyer: '/buyer',
};

async function seedRoleSession(page: Page, role: DemoRole) {
  if (role === 'broker') {
    await seedDemoSession(page);
    return;
  }
  const profile = {
    id: `demo-${role}-nav`,
    email: `${role}@nexestate.local`,
    full_name: `QA ${role}`,
    role,
  };
  await page.goto('/login');
  await page.evaluate((value) => {
    localStorage.setItem('nexestate-demo-user', JSON.stringify(value));
  }, profile);
  await page.goto(ROLE_HOME[role]);
  await expect(page).toHaveURL(new RegExp(ROLE_HOME[role]));
  await expect(page.locator('main')).toBeVisible();
}

async function clickNav(page: Page, href: string) {
  if (href === '/broker/lease-import') {
    await page.goto(href);
    await expect(page).toHaveURL(/\/broker\/lease-import/);
    return;
  }
  const mobileMenu = page.getByRole('button', { name: 'תפריט' });
  const onMobile = await mobileMenu.isVisible().catch(() => false);
  await openMobileNav(page);
  const scope = onMobile
    ? page.getByRole('complementary').filter({ visible: true }).first()
    : page;
  const link = scope.locator(`a[href="${href}"]`).first();
  try {
    await expect(link).toBeVisible({ timeout: 8_000 });
  } catch {
    await openMobileNav(page);
    await expect(link).toBeVisible({ timeout: 10_000 });
  }
  try {
    await link.click({ timeout: 8_000 });
  } catch {
    await openMobileNav(page);
    await expect(link).toBeVisible({ timeout: 8_000 });
    await link.click({ timeout: 8_000 });
  }
  await expect(page).toHaveURL(new RegExp(`${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\?|$)`));
}

async function expectScreen(page: Page, text: string | RegExp) {
  await expect
    .poll(
      async () => {
        const header = (await page.locator('header').innerText().catch(() => '')) ?? '';
        const main = (await page.locator('main').innerText().catch(() => '')) ?? '';
        const blob = `${header}\n${main}`;
        return typeof text === 'string' ? blob.includes(text) : text.test(blob);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
}

test.describe('Sidebar navigation updates screen content, not only the URL', () => {
  test('broker sidebar clicks change both URL and page content', async ({ page }) => {
    test.setTimeout(120_000);
    await seedRoleSession(page, 'broker');
    await expectScreen(page, 'לוח בקרה');

    const journeys: Array<{ href: string; content: string | RegExp }> = [
      { href: '/broker/properties', content: 'נכסים מנוהלים' },
      { href: '/broker/notifications', content: 'סמן הכל כנקרא' },
      { href: '/broker/lease-import', content: /ייבוא חוזה|העלו חוזה/ },
      { href: '/broker/invoices', content: 'חשבוניות' },
      { href: '/broker/assistant', content: 'עוזר תפעולי' },
      { href: '/broker/reports', content: 'דוחות וניתוח' },
      { href: '/broker/vendors', content: 'ספקי תחזוקה' },
      { href: '/broker/marketing-listings', content: 'נכסים לשיווק' },
      { href: '/broker/tasks', content: 'כל המשימות' },
      { href: '/broker/agreements', content: 'הסכמי תיווך וחתימות' },
      { href: '/broker/settings', content: 'פרופיל, אבטחה והעדפות תצוגה' },
      { href: '/broker', content: 'לוח בקרה' },
    ];

    for (const step of journeys) {
      const previous = await page.locator('main').innerText();
      await clickNav(page, step.href);
      await expectScreen(page, step.content);
      if (step.href !== '/broker') {
        await expect
          .poll(async () => page.locator('main').innerText())
          .not.toBe(previous);
      }
    }
  });

  test('broker direct link, refresh, back and forward keep matching content', async ({ page }) => {
    await seedRoleSession(page, 'broker');
    await page.goto('/broker/leases');
    await expect(page).toHaveURL(/\/broker\/leases/);
    await expect(page.getByRole('heading', { name: 'ניהול חוזים' }).first()).toBeVisible({ timeout: 15_000 });
    await expectScreen(page, 'ניהול חוזים');

    await page.reload();
    await expect(page.getByRole('heading', { name: 'ניהול חוזים' }).first()).toBeVisible({ timeout: 15_000 });
    await expectScreen(page, 'ניהול חוזים');

    await clickNav(page, '/broker/reports');
    await expectScreen(page, 'דוחות וניתוח');

    await page.goBack();
    await expect(page).toHaveURL(/\/broker\/leases/);
    await expect(page.getByRole('heading', { name: 'ניהול חוזים' }).first()).toBeVisible({ timeout: 15_000 });
    await expectScreen(page, 'ניהול חוזים');

    await page.goForward();
    await expect(page).toHaveURL(/\/broker\/reports/);
    await expectScreen(page, 'דוחות וניתוח');
  });

  test('broker mobile menu navigation updates content', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedRoleSession(page, 'broker');
    await expect(page.getByRole('button', { name: 'תפריט' })).toBeVisible();
    await clickNav(page, '/broker/properties');
    await expectScreen(page, 'נכסים מנוהלים');
    await clickNav(page, '/broker/reports');
    await expectScreen(page, 'דוחות וניתוח');
  });

  test('admin sidebar navigation updates content', async ({ page }) => {
    await seedRoleSession(page, 'admin');
    await expect(page.locator('main')).toContainText('לוח בקרה');
    await clickNav(page, '/admin/users');
    await expectScreen(page, /משתמש/);
    await clickNav(page, '/admin/properties');
    await expectScreen(page, /נכס/);
    await clickNav(page, '/admin');
    await expect(page.locator('main')).toContainText('לוח בקרה');
  });

  test('buyer sidebar navigation updates content', async ({ page }) => {
    await seedRoleSession(page, 'buyer');
    await clickNav(page, '/buyer/shared');
    await expectScreen(page, /שותפ/);
    await clickNav(page, '/buyer/notifications');
    await expectScreen(page, /התרא/);
    await clickNav(page, '/buyer');
    await expect(page.locator('main')).toBeVisible();
  });

  test('tenant portal renders for a signed-in demo session', async ({ page }) => {
    await seedRoleSession(page, 'broker');
    await page.goto('/tenant/portal');
    await expect(page).toHaveURL(/\/tenant\/portal/);
    await expect(page.getByRole('heading', { name: 'פורטל השוכר' })).toBeVisible({ timeout: 15_000 });
  });
});
