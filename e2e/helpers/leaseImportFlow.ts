import { expect, type Page } from '@playwright/test';

/** Synthetic pipeline finished and step 2 allows continuing to review. */
export async function waitForLeaseImportReadyToMatch(page: Page) {
  await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 60_000 });
}

/** After a synthetic PDF is queued and processed, advance to step 3 (review). */
export async function leaseImportAdvanceToReviewStep(page: Page) {
  await waitForLeaseImportReadyToMatch(page);
  await page.getByRole('button', { name: 'המשך לבדיקת הנתונים' }).click();
  const center = page.getByTestId('lease-review-center');
  await expect(center).toBeVisible({ timeout: 30_000 });
}

/** Opens the collapsible full field list (ממוקד / כל השדות) under the review gate. */
export async function leaseImportOpenAllContractDetails(page: Page) {
  const focused = page.getByRole('button', { name: 'ממוקד' });
  if (!(await focused.isVisible().catch(() => false))) {
    await page.getByText('כל פרטי החוזה', { exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'ממוקד' })).toBeVisible({ timeout: 15_000 });
}

export async function leaseImportOpenStep4Tab(page: Page) {
  await page.getByRole('button', { name: /4\.\s*אישור ושמירה/ }).click();
  await expect(page.getByText('אישור לפני שמירה')).toBeVisible({ timeout: 15_000 });
}