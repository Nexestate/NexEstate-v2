import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';

export const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
export const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const LOCAL_SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

export const PASSWORD = 'LocalTest!2026Aa';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export function serviceClient(): SupabaseClient {
  return createClient(LOCAL_URL, LOCAL_SERVICE, opts);
}

export function anonClient(): SupabaseClient {
  return createClient(LOCAL_URL, LOCAL_ANON, opts);
}

export function suffix(): string {
  return randomBytes(4).toString('hex');
}

/** Signs up through the public allowlisted flow (PR #34) and returns a signed-in client. */
export async function createUser(role: 'broker' | 'buyer', tag: string) {
  const email = `${role}-${tag}@test.local`;
  const signup = await anonClient().auth.signUp({
    email,
    password: PASSWORD,
    options: { data: { full_name: `${role} ${tag}`, role } },
  });
  const alreadyRegistered = signup.error?.message.includes('already registered') ?? false;
  if (signup.error && !alreadyRegistered) throw signup.error;
  const client = anonClient();
  const si = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (si.error) throw si.error;
  // A retried sign-up whose first response was lost reports "already registered" for the account it just made.
  if (alreadyRegistered && Date.now() - new Date(si.data.user!.created_at).getTime() > 120_000) {
    throw signup.error;
  }
  const id = si.data.user!.id;
  await serviceClient().from('profiles').upsert({
    id,
    email,
    full_name: `${role} ${tag}`,
    role,
  });
  return { email, id, client };
}

/** Local stack only: the role-escalation trigger blocks API promotion, so promote via the local DB container. */
export function promoteLocalAdmin(userId: string) {
  if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error(`invalid user id: ${userId}`);
  execSync(
    `docker exec supabase_db_nexestate-v2 psql -U postgres -c "set session_replication_role=replica; update public.profiles set role='admin' where id='${userId}';"`,
    { stdio: 'pipe' },
  );
}

export async function loginViaUi(page: Page, email: string, opts?: { resetSession?: boolean }) {
  await page.context().clearCookies();
  if (opts?.resetSession) {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  }
  await page.goto('/login');
  await page.getByPlaceholder('your@email.com').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(/\/broker|\/buyer|\/admin|\/dashboard/, { timeout: 20_000 });
}

export async function completeSigningWizard(page: Page, tag: string) {
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: 'שם מלא*' }).fill('לקוח מבחן');
  await dlg.getByRole('textbox', { name: 'טלפון*' }).fill('0502223344');
  await dlg.getByRole('textbox', { name: 'אימייל*' }).fill(`lc-${tag}@test.local`);
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.locator('textarea').first().fill('נכס מבחן lifecycle');
  await dlg.getByRole('textbox', { name: 'כתובת מדויקת*' }).fill('רחוב 9, תל אביב');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('textbox', { name: /מחיר/ }).fill('1500000');
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'המשך' }).click();
  await dlg.getByRole('button', { name: 'צור קישור לחתימה' }).click();
}

/** Minimal valid PNG (1x1). */
export function pngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
}
