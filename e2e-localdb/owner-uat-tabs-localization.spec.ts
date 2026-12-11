import { expect, test, type Page } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

const CYRILLIC = /[\u0400-\u04FF]/;
const NATIVE_FILE_TEXT = /No file chosen|Choose File|Файл не выбран|Выберите файл/;

test.use({ locale: 'ru-RU' });

async function assertTabsInsideContainer(page: Page, navLabel: string) {
  const nav = page.getByRole('navigation', { name: navLabel }).filter({ visible: true }).first();
  await expect(nav).toBeVisible();
  const result = await nav.evaluate((el) => {
    const pill = el.firstElementChild as HTMLElement;
    const pillBox = pill.getBoundingClientRect();
    const items = Array.from(pill.children) as HTMLElement[];
    const escaped = items.filter((c) => {
      const b = c.getBoundingClientRect();
      return b.left < pillBox.left - 1 || b.right > pillBox.right + 1;
    });
    const active = pill.querySelector('[aria-current]') as HTMLElement | null;
    const navBox = el.getBoundingClientRect();
    const ab = active?.getBoundingClientRect();
    return {
      escaped: escaped.map((e) => e.innerText),
      activeVisible: ab ? ab.left >= navBox.left - 1 && ab.right <= navBox.right + 1 : false,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(result.escaped, 'tab buttons must stay inside the bordered tab row').toEqual([]);
  expect(result.activeVisible, 'active tab is scrolled into view').toBe(true);
  expect(result.pageOverflow, 'no horizontal page overflow').toBeLessThanOrEqual(0);
}

test.describe('Owner UAT — tabs overflow and localization (ru-RU browser)', () => {
  test('settings tabs stay inside container and file inputs show Hebrew only', async ({ page }, info) => {
    const broker = await createUser('broker', `tabs-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/settings');
    const isMobile = (page.viewportSize()?.width ?? 1280) < 1024;
    const tabs = ['פרופיל', 'סיסמא', 'התראות', 'גבייה וחשבוניות', 'פרופיל שיווקי', 'תצוגה', 'פרטיות'];
    for (const label of tabs) {
      await page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).first().click();
      if (isMobile) await assertTabsInsideContainer(page, 'הגדרות');
    }

    await page.getByRole('button', { name: 'פרופיל שיווקי', exact: true }).filter({ visible: true }).first().click();
    await expect(page.getByText('פרופיל מתווך ציבורי')).toBeVisible();
    const main = await page.locator('main').innerText();
    expect(main).not.toMatch(NATIVE_FILE_TEXT);
    expect(main).not.toMatch(CYRILLIC);
    await expect(page.getByText('לא נבחר קובץ').first()).toBeVisible();
    const escapedPickers = await page.locator('main label:has(input[type="file"])').evaluateAll((labels) =>
      labels.filter((l) => {
        const row = l.parentElement!.getBoundingClientRect();
        const r = l.getBoundingClientRect();
        return r.left < row.left - 1 || r.right > row.right + 1;
      }).length,
    );
    expect(escapedPickers, 'file picker buttons stay inside their tile').toBe(0);
    await page.screenshot({ path: `test-results/owner-uat-tabs/${info.project.name}-settings-public-profile.png`, fullPage: true });
  });

  test('public broker profile lead form shows Hebrew validation', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `ruval-${tag}`);
    await serviceClient().from('broker_public_profiles').insert({
      user_id: broker.id,
      slug: `ruval-${tag}`,
      headline: 'מתווך',
      trade_name: `משרד ${tag}`,
      is_published: true,
      published_at: new Date().toISOString(),
    });
    await page.goto(`/agent/ruval-${tag}`);
    await expect(page.getByText(`משרד ${tag}`)).toBeVisible({ timeout: 15_000 });
    expect(await page.locator('body').innerText()).not.toMatch(CYRILLIC);
    await page.getByRole('button', { name: 'שליחה' }).click();
    const msg = await page.getByPlaceholder('שם מלא').evaluate((el) => (el as HTMLInputElement).validationMessage);
    expect(msg).toBe('יש למלא שדה זה');
    await page.getByPlaceholder('שם מלא').fill('בדיקה');
    await page.getByPlaceholder('אימייל').fill('not-an-email');
    await page.getByRole('button', { name: 'שליחה' }).click();
    const emailMsg = await page.getByPlaceholder('אימייל').evaluate((el) => (el as HTMLInputElement).validationMessage);
    expect(emailMsg).toBe('כתובת האימייל אינה תקינה');
  });

  test('property workspace tabs reachable on mobile', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `ptabs-${tag}`);
    const { data: prop } = await serviceClient()
      .from('properties')
      .insert({
        title: `נכס טאבים ${tag}`,
        address: 'רחוב 1',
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
    await loginViaUi(page, broker.email);
    await page.goto(`/broker/properties/${prop!.id}?tab=documents`);
    await expect(page.locator('main')).toContainText(`נכס טאבים ${tag}`, { timeout: 20_000 });
    const navs = page.locator('main nav[aria-label]').filter({ visible: true });
    const count = await navs.count();
    for (let i = 0; i < count; i++) {
      const label = await navs.nth(i).getAttribute('aria-label');
      if (label && label !== 'פירורי לחם') await assertTabsInsideContainer(page, label);
    }
  });
});
