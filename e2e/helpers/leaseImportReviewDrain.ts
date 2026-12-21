import { expect, type Page } from '@playwright/test';

/** Clears review gate blockers with deterministic button choices (synthetic QA). */
export async function drainLeaseImportReviewBlockers(page: Page, maxRounds = 40) {
  const gate = page.getByTestId('review-continue-gate');
  for (let i = 0; i < maxRounds; i++) {
    const cont = gate.getByRole('button', { name: 'המשך לאישור' });
    if (await cont.isEnabled().catch(() => false)) return;
    const jump = gate.getByRole('button', { name: 'מעבר לנתון הבא לבדיקה' });
    if (await jump.isVisible().catch(() => false)) {
      await jump.click();
      await page.waitForTimeout(150);
    }
    const useUploaded = page.getByRole('button', { name: 'שימוש בערך מהחוזה שהועלה' }).first();
    if (await useUploaded.isVisible().catch(() => false)) {
      await useUploaded.click();
      continue;
    }
    const approve = page.getByRole('button', { name: 'אישור הערך' }).first();
    if (await approve.isVisible().catch(() => false)) {
      await approve.click();
      continue;
    }
    const notInContract = page.getByRole('button', { name: 'לא מופיע בחוזה' }).first();
    if (await notInContract.isVisible().catch(() => false)) {
      await notInContract.click();
      continue;
    }
    const keepExisting = page.getByRole('button', { name: 'שמירה על הנתונים הקיימים' }).first();
    if (await keepExisting.isVisible().catch(() => false)) {
      await keepExisting.click();
      continue;
    }
    break;
  }
  await expect(gate.getByRole('button', { name: 'המשך לאישור' })).toBeEnabled({ timeout: 30_000 });
}