import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test.describe('Phase 10 Wave B — public profiles', () => {
  test('draft broker profile not visible publicly', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `prof-${tag}`);
    const admin = serviceClient();
    const slug = `agent-${tag}`;
    await admin.from('broker_public_profiles').insert({
      user_id: broker.id,
      slug,
      headline: 'טיוטה',
      is_published: false,
    });
    await page.goto(`/agent/${slug}`);
    await expect(page.getByText('הפרופיל לא נמצא')).toBeVisible({ timeout: 15_000 });
  });

  test('published profile + lead creates CRM row', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `pub-${tag}`);
    const admin = serviceClient();
    const slug = `pub-${tag}`;
    await admin.from('broker_public_profiles').insert({
      user_id: broker.id,
      slug,
      headline: 'מתווך QA',
      trade_name: `משרד ${tag}`,
      is_published: true,
      published_at: new Date().toISOString(),
    });
    await page.goto(`/agent/${slug}`);
    await expect(page.getByText(`משרד ${tag}`)).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder('שם מלא').fill('לקוח סינתטי');
    await page.getByPlaceholder('טלפון').fill('0501234567');
    await page.getByRole('button', { name: 'שליחה' }).click();
    await expect(page.getByText(/נשלחה/)).toBeVisible({ timeout: 10_000 });
    const { data: leads } = await admin
      .from('leads')
      .select('id, source, broker_id')
      .eq('broker_id', broker.id)
      .eq('source', 'broker_profile');
    expect((leads ?? []).length).toBeGreaterThan(0);
  });

  test('broker can open marketing profile settings', async ({ page }) => {
    const broker = await createUser('broker', `set-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/settings');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).click();
    await expect(page.getByText('פרופיל מתווך ציבורי')).toBeVisible();
    await expect(page.getByText('פרופיל משרד תיווך')).toBeVisible();
  });
});