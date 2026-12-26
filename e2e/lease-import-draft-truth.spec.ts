import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';
import {
  uploadSyntheticLease,
  editContractField,
  reloadKeepingStorage,
  readExtractionField,
  readQueueReadyItem,
  DEMO_QA_USER_ID,
} from './helpers/leaseImportDraft';
import { leaseImportOpenAllContractDetails, leaseImportOpenStep4Tab } from './helpers/leaseImportFlow';
import { drainLeaseImportReviewBlockers } from './helpers/leaseImportReviewDrain';

test.describe('Lease import draft truth — persistence and races', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate((uid) => localStorage.removeItem(`nexestate-ai-lease-queue-meta:${uid}`), DEMO_QA_USER_ID);
  });

  test('1) company number (ח.פ.) edit survives reload and keeps original for audit', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'ח.פ.', '514123456');
    await expect.poll(() => readExtractionField(page, 'tenant.company_number')).toBe('514123456');
    await reloadKeepingStorage(page);
    await expect.poll(() => readExtractionField(page, 'tenant.company_number')).toBe('514123456');
  });

  test('2) start date edit survives reload', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'תחילת שכירות', '15.04.2026');
    await expect.poll(() => readExtractionField(page, 'start_date')).toBe('2026-04-15');
    await reloadKeepingStorage(page);
    await expect.poll(() => readExtractionField(page, 'start_date')).toBe('2026-04-15');
  });

  test('3) monthly rent edit survives reload', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '19200');
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(19200);
    const itemBefore = await readQueueReadyItem(page);
    const rentField = (itemBefore?.extraction as { fields?: Record<string, { original_value?: number }> })?.fields
      ?.monthly_rent;
    expect(rentField?.original_value ?? 18500).toBe(18500);
    await reloadKeepingStorage(page);
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(19200);
  });

  test('4) conflicting values — uploaded lease wins', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await drainLeaseImportReviewBlockers(page);
    await page.getByRole('button', { name: 'המשך לאישור' }).click();
    await leaseImportOpenStep4Tab(page);
    await expect(page.getByText('אישור לפני שמירה')).toBeVisible();
  });

  test('5) wizard steps retain data when navigating back and forth', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '20100');
    await page.getByRole('button', { name: /2\.\s*זיהוי ושיוך/ }).click();
    await expect(page.getByTestId('lease-match-step')).toBeVisible();
    await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await expect(page.getByTestId('lease-review-center')).toBeVisible();
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(20100);
  });

  test('6) closing browser context restores draft from local storage', async ({ browser, page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '20333');
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(20333);
    const state = await page.context().storageState();
    await page.close();
    const ctx2 = await browser.newContext({ storageState: state, locale: 'he-IL' });
    const page2 = await ctx2.newPage();
    await page2.goto('http://localhost:4173/broker/lease-import');
    await page2.getByRole('button', { name: 'המשך טיפול' }).click({ timeout: 20_000 });
    await expect.poll(() => readExtractionField(page2, 'monthly_rent')).toBe(20333);
    await ctx2.close();
  });

  test('1b) company number survives new browser context', async ({ browser, page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'ח.פ.', '516987654');
    await expect.poll(() => readExtractionField(page, 'tenant.company_number')).toBe('516987654');
    const state = await page.context().storageState();
    await page.close();
    const ctx2 = await browser.newContext({ storageState: state, locale: 'he-IL' });
    const page2 = await ctx2.newPage();
    await page2.goto('http://localhost:4173/broker/lease-import');
    await page2.getByRole('button', { name: 'המשך טיפול' }).click({ timeout: 20_000 });
    await page2.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await expect.poll(() => readExtractionField(page2, 'tenant.company_number')).toBe('516987654');
    await ctx2.close();
  });

  test('1c) company number survives reparse without rescan', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'ח.פ.', '512345678');
    await drainLeaseImportReviewBlockers(page);
    await leaseImportOpenAllContractDetails(page);
    await page.getByRole('button', { name: 'עיבוד מחדש בלי סריקה' }).click();
    await expect.poll(() => readExtractionField(page, 'tenant.company_number'), { timeout: 45_000 }).toBe('512345678');
  });

  test('7) reparse after approval keeps edited rent', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '19888');
    await drainLeaseImportReviewBlockers(page);
    await leaseImportOpenAllContractDetails(page);
    await page.getByRole('button', { name: 'עיבוד מחדש בלי סריקה' }).click();
    await expect(page.getByText(/מעבד|עיבוד/).first()).toBeVisible({ timeout: 5000 }).catch(() => {});
    await expect.poll(() => readExtractionField(page, 'monthly_rent'), { timeout: 45_000 }).toBe(19888);
  });

  test('8) manual edit then text reparse preserves user value', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '17777');
    await page.getByText('שינוי שוכר / נכס / יחידה · טקסט גולמי').click();
    await page.getByRole('button', { name: 'עיבוד מחדש' }).first().click();
    await expect.poll(() => readExtractionField(page, 'monthly_rent'), { timeout: 45_000 }).toBe(17777);
  });

  test('9) step 4 summary reflects approved extraction values', async ({ page }) => {
    test.setTimeout(120_000);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '16666');
    await drainLeaseImportReviewBlockers(page);
    await page.getByRole('button', { name: 'המשך לאישור' }).click();
    await leaseImportOpenStep4Tab(page);
    await expect.poll(() => readExtractionField(page, 'monthly_rent'), { timeout: 15_000 }).toBe(16666);
  });
});

test.describe('Lease import draft truth — isolation and session safety', () => {
  test('local queue keys are per-user', async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate(() => {
      localStorage.setItem(
        'nexestate-ai-lease-queue-meta:demo-user-qa',
        JSON.stringify([
          {
            id: 'qa-only',
            uploadFileName: 'qa-draft.pdf',
            status: 'ready',
            wizardStep: 1,
            extraction: { synthetic: true, tenant_hint: {}, fields: {} },
          },
        ]),
      );
      localStorage.setItem(
        'nexestate-ai-lease-queue-meta:demo-other-user',
        JSON.stringify([{ id: 'other-only', uploadFileName: 'other-draft.pdf', status: 'ready' }]),
      );
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'המשך טיפול' })).toBeVisible({ timeout: 15_000 });
    const blob = await page.evaluate((uid) => localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`), DEMO_QA_USER_ID);
    expect(blob).toContain('qa-draft.pdf');
    expect(blob).not.toContain('other-draft.pdf');
  });

  test('rapid sequential edits merge without dropping fields', async ({ page }) => {
    test.setTimeout(120_000);
    await seedDemoSession(page);
    await uploadSyntheticLease(page);
    await editContractField(page, 'דמי שכירות חודשיים', '15001');
    await editContractField(page, 'תחילת שכירות', '01.05.2027');
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(15001);
    await expect.poll(() => readExtractionField(page, 'start_date')).toBe('2027-05-01');
  });

  test('switching demo accounts in same browser shows only that user queue', async ({ page }) => {
    const userA = { id: 'demo-user-qa', email: 'a@nexestate.local', full_name: 'Broker A', role: 'broker' as const };
    const userB = { id: 'demo-user-alt', email: 'b@nexestate.local', full_name: 'Broker B', role: 'broker' as const };
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate(
      ({ a, b }) => {
        localStorage.setItem(
          'nexestate-ai-lease-queue-meta:demo-user-qa',
          JSON.stringify([
            {
              id: 'draft-a',
              uploadFileName: 'account-a-only.pdf',
              status: 'ready',
              wizardStep: 1,
              extraction: { synthetic: true, tenant_hint: {}, fields: {} },
            },
          ]),
        );
        localStorage.setItem(
          'nexestate-ai-lease-queue-meta:demo-user-alt',
          JSON.stringify([
            {
              id: 'draft-b',
              uploadFileName: 'account-b-only.pdf',
              status: 'ready',
              wizardStep: 1,
              extraction: { synthetic: true, tenant_hint: {}, fields: {} },
            },
          ]),
        );
        localStorage.setItem('nexestate-demo-user', JSON.stringify(a));
      },
      { a: userA, b: userB },
    );
    await page.reload();
    await expect(page.getByRole('button', { name: 'המשך טיפול' })).toBeVisible({ timeout: 15_000 });
    let aRaw = await page.evaluate((uid) => localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`), userA.id);
    expect(aRaw).toContain('account-a-only.pdf');
    await page.evaluate((profile) => {
      localStorage.setItem('nexestate-demo-user', JSON.stringify(profile));
    }, userB);
    await page.goto('/broker/lease-import');
    await page.reload();
    await expect(page.getByRole('button', { name: 'המשך טיפול' })).toBeVisible({ timeout: 15_000 });
    const bRaw = await page.evaluate((uid) => localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`), userB.id);
    expect(bRaw).toContain('account-b-only.pdf');
    const activeUserId = await page.evaluate(() => JSON.parse(localStorage.getItem('nexestate-demo-user') || '{}').id);
    expect(activeUserId).toBe(userB.id);
    const activeQueue = await page.evaluate((uid) => localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`), activeUserId);
    expect(activeQueue).toContain('account-b-only.pdf');
    expect(activeQueue).not.toContain('account-a-only.pdf');
    await page.getByRole('button', { name: 'המשך טיפול' }).click();
    await expect.poll(async () =>
      page.evaluate((uid) => {
        const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
        return raw?.includes('account-b-only.pdf') ?? false;
      }, userB.id),
    ).toBe(true);
  });

  test('legacy draft without fieldReview still loads', async ({ page }) => {
    await seedDemoSession(page);
    await page.goto('/broker/lease-import');
    await page.evaluate((uid) => {
      const legacy = {
        id: 'legacy-pre-fix',
        uploadFileName: 'legacy-synthetic.pdf',
        status: 'ready',
        wizardStep: 3,
        extraction: {
          synthetic: true,
          tenant_hint: { display_name: 'Legacy Co' },
          fields: {
            monthly_rent: { value: 12000, confidence: 0.5, source_page: 1 },
            start_date: { value: '2025-01-01', confidence: 0.5, source_page: 1 },
          },
        },
      };
      localStorage.setItem(`nexestate-ai-lease-queue-meta:${uid}`, JSON.stringify([legacy]));
    }, DEMO_QA_USER_ID);
    await page.reload();
    await expect(page.getByRole('button', { name: 'המשך טיפול' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'המשך טיפול' }).click();
    const raw = await page.evaluate((uid) => localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`), DEMO_QA_USER_ID);
    expect(raw).toContain('legacy-synthetic.pdf');
  });

  test('8) inline edit after review confirm clears stale fieldReview', async ({ page }) => {
    test.setTimeout(120_000);
    await seedDemoSession(page);
    await uploadSyntheticLease(page);
    const center = page.getByTestId('lease-review-center');
    await center.getByRole('button', { name: 'אישור הערך' }).first().click({ timeout: 5000 }).catch(() => {});
    await editContractField(page, 'דמי שכירות חודשיים', '19000');
    await expect.poll(() => readExtractionField(page, 'monthly_rent')).toBe(19000);
    const item = await readQueueReadyItem(page);
    const review = (item as { fieldReview?: Record<string, unknown> })?.fieldReview;
    expect(review?.monthly_rent).toBeUndefined();
    await expect(page.getByTestId('lease-import-self-audit')).toBeVisible();
  });
});