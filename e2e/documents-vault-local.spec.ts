import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loginLocalBroker } from './helpers/localSupabaseAuth';
import {
  LOCAL_E2E_PASSWORD,
  seedLocalDocumentsFixture,
  type DocumentsE2EFixture,
} from './helpers/seedLocalDocumentsFixture';

const runLocal = process.env.LOCAL_E2E_SUPABASE === '1';
const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

test.describe('Documents vault (Supabase Local)', () => {
  test.skip(!runLocal, 'Set LOCAL_E2E_SUPABASE=1 and apply tenant-documents migration locally');

  let fixture: DocumentsE2EFixture;

  test.beforeAll(async () => {
    fixture = await seedLocalDocumentsFixture();
  });

  test('login → tenant edit → upload → vault → preview → download → filter', async ({ page }, testInfo) => {
    const pngPath = join(tmpdir(), `vault-upload-${fixture.suffix}.png`);
    writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));

    await loginLocalBroker(page, fixture.brokerEmail, fixture.brokerPassword);
    await page.goto('/broker/documents');
    await expect(page.getByRole('heading', { name: 'כספת מסמכים' })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: testInfo.outputPath('01-vault-list.png'), fullPage: true });

    await expect(page.getByRole('button', { name: fixture.tenantName })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: fixture.tenantName }).click();
    await expect(page.getByRole('heading', { name: 'פרטי שוכר' })).toBeVisible();

    await page.getByRole('button', { name: /עריכה/i }).click();
    const editModal = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /עריכת שוכר/i }) });
    await expect(editModal).toBeVisible({ timeout: 10_000 });

    const uploadRow = editModal.locator('li').filter({ has: page.getByText('תעודת זהות', { exact: true }) });
    const fileInput = uploadRow.locator('input[type="file"]');
    await fileInput.setInputFiles(pngPath);

    await expect(uploadRow.getByText('הועלה')).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: testInfo.outputPath('02-tenant-upload.png'), fullPage: true });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await broker.auth.signInWithPassword({ email: fixture.brokerEmail, password: fixture.brokerPassword });
    const { data: tenantRow } = await broker.from('tenants').select('document_files').eq('id', fixture.tenantId).single();
    const files = Array.isArray(tenantRow?.document_files) ? tenantRow.document_files : [];
    expect(files.length).toBeGreaterThanOrEqual(1);
    const uploaded = files.find((f: { requirement_id?: string }) => f.requirement_id === 'id');
    expect(uploaded?.storage_path).toContain(`${fixture.propertyId}/${fixture.tenantId}`);

    const { data: signed } = await broker.storage.from('tenant-documents').createSignedUrl(uploaded.storage_path, 120);
    expect(signed?.signedUrl).toBeTruthy();

    await page.goto('/broker/documents');
    await page.getByPlaceholder('חיפוש שוכר או נכס').fill(fixture.tenantName);
    await expect(page.getByRole('table').getByRole('link', { name: fixture.propertyTitle })).toBeVisible();
    await page.getByRole('button', { name: 'רק חסרים' }).click();
    await page.screenshot({ path: testInfo.outputPath('03-filter-missing.png'), fullPage: true });

    await page.getByRole('button', { name: fixture.tenantName }).click();
    await page.getByRole('button', { name: /עריכה/i }).click();
    const editModal2 = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /עריכת שוכר/i }) });
    await editModal2.getByRole('button', { name: 'תצוגה מקדימה' }).click();
    await expect(editModal2.locator('img')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: testInfo.outputPath('04-preview-modal.png'), fullPage: true });
    await page.keyboard.press('Escape');

    expect(signed?.signedUrl).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('05-vault-after-upload.png'), fullPage: true });
  });

  test('intruder cannot read storage path', async () => {
    const intruder = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await intruder.auth.signInWithPassword({ email: fixture.intruderEmail, password: LOCAL_E2E_PASSWORD });
    const { data: rows } = await intruder.from('tenants').select('id').eq('id', fixture.tenantId);
    expect(rows?.length ?? 0).toBe(0);
    const { error } = await intruder.storage.from('tenant-documents').download(fixture.historicalStoragePath);
    expect(error).toBeTruthy();
  });

  test('partner on shared property can download doc', async () => {
    const partner = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await partner.auth.signInWithPassword({ email: fixture.partnerEmail, password: LOCAL_E2E_PASSWORD });
    const { error } = await partner.storage.from('tenant-documents').download(fixture.historicalStoragePath);
    expect(error).toBeNull();
  });

  test('historical path remains for broker', async () => {
    const broker = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
    await broker.auth.signInWithPassword({ email: fixture.brokerEmail, password: LOCAL_E2E_PASSWORD });
    const { error } = await broker.storage.from('tenant-documents').download(fixture.historicalStoragePath);
    expect(error).toBeNull();
  });

  test('upload without active lease shows error (no orphan metadata)', async ({ page }) => {
    const SERVICE =
      process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
    const admin = createClient(LOCAL_URL, SERVICE, { auth: { persistSession: false } });
    const { data: beforeRow } = await admin
      .from('tenants')
      .select('document_files')
      .eq('id', fixture.tenantId)
      .single();
    const beforeCount = Array.isArray(beforeRow?.document_files) ? beforeRow.document_files.length : 0;
    await admin.from('leases').update({ is_active: false }).eq('tenant_id', fixture.tenantId);

    await loginLocalBroker(page, fixture.brokerEmail, fixture.brokerPassword);
    await page.goto('/broker/documents');
    await expect(page.getByRole('button', { name: fixture.tenantName })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: fixture.tenantName }).click();
    await page.getByRole('button', { name: /עריכה/i }).click();
    const editModal = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /עריכת שוכר/i }) });

    const pngPath = join(tmpdir(), `fail-${fixture.suffix}.png`);
    writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const row = editModal.locator('li').filter({ has: page.getByText('תעודת זהות', { exact: true }) });
    await row.locator('input[type="file"]').setInputFiles(pngPath);
    await expect(
      editModal.getByText(/לא נמצא חוזה פעיל|אין חוזה פעיל|העלאה נכשלה/i),
    ).toBeVisible({ timeout: 20_000 });

    const { data: t } = await admin.from('tenants').select('document_files').eq('id', fixture.tenantId).single();
    const docCount = Array.isArray(t?.document_files) ? t.document_files.length : 0;
    expect(docCount).toBe(beforeCount);

    await admin.from('leases').update({ is_active: true }).eq('tenant_id', fixture.tenantId);
  });
});