import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, serviceClient, suffix } from './helpers';

/**
 * Wave 3 — tenant messaging UI→DB against Supabase Local + local Edge (mock provider).
 * Requires `supabase functions serve` so `send-tenant-messages` is reachable.
 */
test.describe.serial('tenant messaging UI→DB (Supabase Local)', () => {
  const tag = suffix();
  const admin = serviceClient();
  let broker: Awaited<ReturnType<typeof createUser>>;
  let other: Awaited<ReturnType<typeof createUser>>;
  let propertyId = '';
  const names = {
    ok: `שוכר תקין ${tag}`,
    fail: `שוכר נכשל ${tag}`,
    noEmail: `שוכר ללא מייל ${tag}`,
  };
  const ids: Record<keyof typeof names, string> = { ok: '', fail: '', noEmail: '' };
  let otherTenantId = '';
  let leaseSnapshot: unknown[] = [];

  test.beforeAll(async () => {
    broker = await createUser('broker', `msg-${tag}`);
    other = await createUser('broker', `msgo-${tag}`);
    const { data: prop, error } = await admin
      .from('properties')
      .insert({ title: `בניין הודעות ${tag}`, address: 'רחוב ההודעות 3', city: 'תל אביב', broker_id: broker.id, owner_id: broker.id, price: 1, visibility: 'private', featured: false })
      .select('id')
      .single();
    if (error) throw error;
    propertyId = prop.id;
    const { data: tenants, error: tErr } = await admin
      .from('tenants')
      .insert([
        { manager_id: broker.id, full_name: names.ok, email: `ok-${tag}@test.local`, phone: '0501234567' },
        { manager_id: broker.id, full_name: names.fail, email: `t+fail-${tag}@test.local` },
        { manager_id: broker.id, full_name: names.noEmail },
        { manager_id: other.id, full_name: `שוכר זר ${tag}`, email: `x-${tag}@test.local` },
      ])
      .select('id, full_name');
    if (tErr) throw tErr;
    ids.ok = tenants!.find((t) => t.full_name === names.ok)!.id;
    ids.fail = tenants!.find((t) => t.full_name === names.fail)!.id;
    ids.noEmail = tenants!.find((t) => t.full_name === names.noEmail)!.id;
    otherTenantId = tenants!.find((t) => t.full_name.startsWith('שוכר זר'))!.id;
    const { data: units, error: uErr } = await admin
      .from('property_units')
      .insert(
        ['1', '2', '3'].map((n) => ({ property_id: propertyId, broker_id: broker.id, unit_number: `${n}${tag}`, unit_status: 'occupied', monthly_rent: 4000 })),
      )
      .select('id, unit_number');
    if (uErr) throw uErr;
    const tenantOrder = [ids.ok, ids.fail, ids.noEmail];
    const { data: leases, error: lErr } = await admin
      .from('leases')
      .insert(
        units!.map((u, i) => ({
          property_id: propertyId,
          unit_id: u.id,
          tenant_id: tenantOrder[i],
          manager_id: broker.id,
          start_date: '2026-01-01',
          end_date: '2027-12-31',
          monthly_rent: 4000,
          is_active: true,
        })),
      )
      .select('*');
    if (lErr) throw lErr;
    leaseSnapshot = leases!;
  });

  test.afterAll(async () => {
    await admin.from('tenant_message_batches').delete().in('manager_id', [broker.id, other.id]);
    await admin.from('leases').delete().eq('property_id', propertyId);
    await admin.from('property_units').delete().eq('property_id', propertyId);
    await admin.from('tenants').delete().in('id', [...Object.values(ids), otherTenantId]);
    await admin.from('properties').delete().eq('id', propertyId);
  });

  test('bulk email to property tenants: preview, confirm, partial result, retry, history', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await expect(page.getByText(names.ok).locator('visible=true').first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'הודעה לשוכרים' }).click();
    const dialog = page.getByRole('dialog', { name: 'משלוח הודעה לשוכרים' });
    await expect(dialog.getByText('נמענים (3/3)')).toBeVisible();
    await dialog.locator('#tenant-message-channel').selectOption('email');
    await expect(dialog.getByText('1 נמענים ללא אימייל — ידולגו.')).toBeVisible();
    await dialog.locator('#tenant-message-kind').selectOption('maintenance');
    await dialog.locator('input[name="tenant-message-subject"]').fill(`תחזוקה ${tag}`);
    await expect(dialog.locator('pre')).toContainText('תוחל תחזוקה בנכס');
    await expect(dialog.locator('pre')).not.toContainText('{{name}}');

    await dialog.getByRole('button', { name: 'המשך לאישור' }).click();
    const confirm = page.getByRole('dialog', { name: 'אישור משלוח' });
    await expect(confirm.getByText('ל-3 שוכרים בערוץ «אימייל»')).toBeVisible();
    await confirm.getByRole('button', { name: 'אשר שליחה' }).click();

    const result = page.getByTestId('tenant-message-result');
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result.getByText('נשלחו: 1')).toBeVisible();
    await expect(result.getByText('נכשלו: 1')).toBeVisible();
    await expect(result.getByText('דולגו (ללא אימייל): 1')).toBeVisible();
    await page.screenshot({ path: 'test-results/localdb/wave3-message-result.png' });

    const { data: batches } = await admin
      .from('tenant_message_batches')
      .select('id, status, channel, subject, property_id, recipient_count')
      .eq('manager_id', broker.id);
    expect(batches).toHaveLength(1);
    expect(batches![0]).toMatchObject({ status: 'partial', channel: 'email', subject: `תחזוקה ${tag}`, recipient_count: 3 });

    await result.getByRole('button', { name: 'שליחה חוזרת לנכשלים' }).click();
    await expect
      .poll(async () => {
        const { data } = await admin
          .from('tenant_message_recipients')
          .select('attempts, status')
          .eq('batch_id', batches![0].id)
          .eq('tenant_id', ids.fail)
          .single();
        return data;
      })
      .toMatchObject({ attempts: 2, status: 'failed' });
    await expect(result.getByRole('button', { name: 'שליחה חוזרת לנכשלים' })).toBeEnabled();
    const { data: okRow } = await admin
      .from('tenant_message_recipients')
      .select('attempts, status')
      .eq('batch_id', batches![0].id)
      .eq('tenant_id', ids.ok)
      .single();
    expect(okRow).toMatchObject({ attempts: 1, status: 'sent' });
    await result.getByRole('button', { name: 'סגירה' }).click();

    await page.getByText(names.ok).locator('visible=true').first().click();
    await page.getByRole('dialog', { name: 'פרטי שוכר' }).getByRole('button', { name: 'הודעות', exact: true }).click();
    const history = page.getByTestId('tenant-message-history');
    await expect(history.getByText(`תחזוקה ${tag}`)).toBeVisible({ timeout: 15_000 });
    await expect(history.getByText('נשלח', { exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/localdb/wave3-tenant-history.png' });
  });

  test('single tenant internal record from tenant card + leases untouched', async ({ page }) => {
    await loginViaUi(page, broker.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.getByText(names.noEmail).locator('visible=true').first().click();
    await page.getByRole('button', { name: 'שליחת הודעה' }).click();
    const dialog = page.getByRole('dialog', { name: 'משלוח הודעה לשוכרים' });
    await expect(dialog.getByText(`נמען: ${names.noEmail}`)).toBeVisible();
    await dialog.locator('input[name="tenant-message-subject"]').fill(`פנימי ${tag}`);
    await dialog.getByRole('button', { name: 'המשך לאישור' }).click();
    await page.getByRole('dialog', { name: 'אישור משלוח' }).getByRole('button', { name: 'אשר שליחה' }).click();
    await expect(page.getByText('ההודעה תועדה בכרטיס של 1 שוכרים')).toBeVisible({ timeout: 15_000 });

    const { data: rows } = await admin
      .from('tenant_message_recipients')
      .select('status, batch:tenant_message_batches!inner(subject, channel)')
      .eq('tenant_id', ids.noEmail);
    const internal = (rows ?? []).find((r) => (r.batch as unknown as { subject: string }).subject === `פנימי ${tag}`);
    expect(internal?.status).toBe('sent');

    const { data: leasesAfter } = await admin.from('leases').select('*').eq('property_id', propertyId);
    const strip = (l: Record<string, unknown>) => ({ ...l, updated_at: undefined });
    expect((leasesAfter ?? []).map(strip).sort((a, b) => String(a.id).localeCompare(String(b.id)))).toEqual(
      (leaseSnapshot as Record<string, unknown>[]).map(strip).sort((a, b) => String(a.id).localeCompare(String(b.id))),
    );
  });

  test('other broker cannot see the tenants or their message history', async ({ page }) => {
    const { data } = await other.client.from('tenant_message_recipients').select('id').in('tenant_id', Object.values(ids));
    expect(data ?? []).toHaveLength(0);
    const forged = await other.client.rpc('create_tenant_message_batch', {
      p_idempotency_key: `forged-${tag}`,
      p_property_id: null,
      p_tenant_ids: [ids.ok],
      p_channel: 'email',
      p_template_key: 'custom',
      p_subject: 'x',
      p_body: 'x',
    });
    expect(forged.error?.message).toContain('tenant_not_permitted');

    await loginViaUi(page, other.email);
    await page.goto('/broker/tenants');
    await page.getByPlaceholder('חיפוש שוכר, נכס, יחידה, טלפון...').fill(tag);
    await page.waitForTimeout(3000);
    await expect(page.getByText(names.ok).locator('visible=true')).toHaveCount(0);
  });
});
