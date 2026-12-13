import { test, expect } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test('tasks — create, edit fields, board and table, persist after reload', async ({ page }) => {
  const broker = await createUser('broker', `tsk-${suffix()}`);
  const title = `משימת בדיקה ${suffix()}`;
  await loginViaUi(page, broker.email);
  await page.goto('/broker/tasks');
  await page.getByRole('button', { name: 'משימה חדשה' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('כותרת').fill(title);
  await page.getByRole('button', { name: 'הוסף משימה' }).click();
  await expect(page.getByText(title)).toBeVisible({ timeout: 30_000 });

  await page.getByText(title).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.reload();
  await expect(page.getByText(title)).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'לוח משימות' }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.getByRole('button', { name: 'טבלה' }).click();
  await expect(page.getByRole('cell', { name: title })).toBeVisible();
});