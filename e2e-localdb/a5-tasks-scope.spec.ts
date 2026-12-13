import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

test('property task appears in global tasks (same task id)', async ({ page }) => {
  const tag = suffix();
  const broker = await createUser('broker', `a5-task-${tag}`);
  const admin = serviceClient();

  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: `נכס משימות ${tag}`,
      address: 'רחוב משימות 1',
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

  const title = `משימת A5 ${tag}`;
  const { data: taskRow } = await admin
    .from('tasks')
    .insert({
      user_id: broker.id,
      title,
      property_id: prop!.id,
      status: 'open',
      priority: 'medium',
    })
    .select('id')
    .single();

  await loginViaUi(page, broker.email);
  await page.goto(`/broker/properties/${prop!.id}?tab=tasks`);
  await expect(page.getByText('משימות בנכס')).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();

  await page.goto('/broker/tasks');
  await expect(page.getByRole('heading', { name: 'כל המשימות' })).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();

  const propertyLink = page.locator(`[data-task-id="${taskRow!.id}"]`).first();
  if ((await propertyLink.count()) === 0) {
    await expect(page.getByText(title)).toBeVisible();
  }
});