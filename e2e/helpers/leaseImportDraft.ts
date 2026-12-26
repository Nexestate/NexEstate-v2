import { expect, type Page } from '@playwright/test';
import { leaseImportAdvanceToReviewStep, leaseImportOpenAllContractDetails } from './leaseImportFlow';

export const DEMO_QA_USER_ID = 'demo-user-qa';
const QUEUE_PREFIX = 'nexestate-ai-lease-queue-meta:';

export async function uploadSyntheticLease(page: Page) {
  await page.goto('/broker/lease-import');
  await page.getByLabel('בחירת קובץ').setInputFiles({
    name: 'synthetic-lease-office-tlv-001.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
  });
  await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible({ timeout: 60_000 });
  await leaseImportAdvanceToReviewStep(page);
}

export async function readQueueReadyItem(page: Page, userId = DEMO_QA_USER_ID) {
  return page.evaluate((uid) => {
    const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
    if (!raw) return null;
    const items = JSON.parse(raw) as Array<{ status?: string; extraction?: unknown; fieldReview?: unknown }>;
    return items.find((i) => i.status === 'ready') ?? items[0] ?? null;
  }, userId);
}

export async function readExtractionField(
  page: Page,
  path: string,
  userId = DEMO_QA_USER_ID,
): Promise<unknown> {
  return page.evaluate(
    ({ uid, fieldPath }) => {
      const raw = localStorage.getItem(`nexestate-ai-lease-queue-meta:${uid}`);
      if (!raw) return undefined;
      const items = JSON.parse(raw) as Array<{ extraction?: Record<string, unknown> }>;
      const item = items.find((i) => (i as { status?: string }).status === 'ready') ?? items[0];
      const ex = item?.extraction as { fields?: Record<string, { value?: unknown }>; tenant_hint?: Record<string, unknown> };
      if (!ex) return undefined;
      if (fieldPath.startsWith('tenant.')) {
        const k = fieldPath.slice('tenant.'.length);
        return ex.tenant_hint?.[k];
      }
      const f = ex.fields?.[fieldPath as keyof typeof ex.fields];
      return f && typeof f === 'object' && 'value' in f ? (f as { value?: unknown }).value : undefined;
    },
    { uid: userId, fieldPath: path },
  );
}

/** Edit a field inside «כל פרטי החוזה» via the inline עריכה control. */
export async function editContractField(page: Page, labelHe: string, nextValue: string) {
  await leaseImportOpenAllContractDetails(page);
  const pane = page.locator(
    '[data-testid="lease-import-data-pane"], [data-testid="lease-import-data-pane-mobile"]',
  );
  if ((await pane.count()) === 0) {
    await page.getByRole('button', { name: 'נתוני חוזה' }).click();
  }
  const visiblePane = pane.filter({ visible: true });
  const scoped = (await visiblePane.count()) > 0 ? visiblePane.first() : page.locator('main');
  const tenantField =
    labelHe === 'ח.פ.' ||
    labelHe === 'ת.ז.' ||
    labelHe.startsWith('שם ') ||
    labelHe === 'טלפון' ||
    labelHe === 'דוא״ל';
  if (tenantField) {
    await scoped.getByRole('button', { name: 'ממוקד' }).click();
  } else {
    await scoped.getByRole('button', { name: 'הצגת כל פרטי החוזה' }).click();
  }
  await scoped.getByRole('button', { name: 'פתיחת הכל' }).click();
  if (tenantField) {
    const tenantSummary = scoped.locator('summary').filter({ hasText: 'פרטי השוכר' }).first();
    if (await tenantSummary.isVisible().catch(() => false)) {
      const tenantOpen = await tenantSummary.evaluate((el) => (el.parentElement as HTMLDetailsElement | null)?.open ?? false);
      if (!tenantOpen) await tenantSummary.click();
    }
  }
  const row = scoped.locator(`[data-testid="lease-import-inline-field"][data-field-label="${labelHe}"]`).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await row.getByRole('button', { name: 'עריכה' }).click();
  const input = row.locator('input').first();
  await input.fill(nextValue);
  await input.press('Enter');
  await expect(input).toBeHidden({ timeout: 10_000 });
}

export async function approveFirstReviewValue(page: Page) {
  const btn = page.getByRole('button', { name: 'אישור הערך' }).first();
  if (await btn.isVisible().catch(() => false)) await btn.click();
}

export async function resolveReconcileWithUploaded(page: Page) {
  const btn = page.getByRole('button', { name: 'שימוש בערך מהחוזה שהועלה' }).first();
  while (await btn.isVisible().catch(() => false)) {
    await btn.click();
    await page.waitForTimeout(200);
  }
}

export async function reloadKeepingStorage(page: Page) {
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ייבוא חוזה' })).toBeVisible({ timeout: 20_000 });
  const resume =
    page.getByRole('button', { name: 'המשך טיפול' }).first();
  if (await resume.isVisible().catch(() => false)) {
    await resume.click();
  } else {
    const card = page.locator('div.rounded-xl').filter({ hasText: 'synthetic-lease-office-tlv-001.pdf' }).first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.getByRole('button', { name: 'המשך טיפול' }).click();
  }
  await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
  await expect(page.getByTestId('lease-review-center')).toBeVisible({ timeout: 20_000 });
}