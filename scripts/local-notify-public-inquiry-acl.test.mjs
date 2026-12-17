/**
 * ACL regression for the inquiry-email Edge hotfix.
 * Proves service secret cannot SELECT locked inquiry tables, while claim RPCs work.
 * Does NOT create inquiries, send email, or retry owner rows.
 *
 * Usage: node scripts/local-notify-public-inquiry-acl.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const local = { ...loadEnvFile(join(process.cwd(), '.env.local')), ...process.env };
const url = (local.VITE_SUPABASE_URL || local.SUPABASE_URL || '').replace(/\/$/, '');
const secret = local.SUPABASE_SERVICE_ROLE_KEY || '';
const anon = local.VITE_SUPABASE_ANON_KEY || local.SUPABASE_ANON_KEY || '';

assert(url && secret && anon, 'missing url/secret/anon in .env.local');

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const fakeId = '00000000-0000-4000-8000-000000000099';

const tableSelect = await admin.from('public_site_inquiries').select('id').eq('id', fakeId).maybeSingle();
assert(tableSelect.error && /permission denied/i.test(tableSelect.error.message || ''), 'table SELECT must be denied');

const claim = await admin.rpc('claim_public_inquiry_email_slot', {
  p_inquiry_id: fakeId,
  p_channel: 'visitor',
  p_retry: false,
  p_max_age_minutes: 15,
});
assert(!claim.error, `claim RPC must work: ${claim.error?.message}`);
assert(claim.data == null || (Array.isArray(claim.data) && claim.data.length === 0), 'fake id → no claim row');

const edgeSource = readFileSync(join(process.cwd(), 'supabase/functions/notify-public-inquiry/index.ts'), 'utf8');
assert(!/\.from\(\s*['"]public_site_inquiries['"]\s*\)/.test(edgeSource), 'Edge must not SELECT inquiries table');
assert(edgeSource.includes('claim_public_inquiry_email_slot'), 'Edge must claim via RPC');
assert(edgeSource.includes('finalize_public_inquiry_email_slot'), 'Edge must finalize via RPC');
assert(edgeSource.includes('p_claim_token'), 'finalize must pass claim_token');
assert(!edgeSource.includes('notify_public_inquiry_inapp_admins'), 'Edge-only hotfix must not require new in-app migration');
assert(/verify_jwt\s*=\s*true/.test(readFileSync(join(process.cwd(), 'supabase/config.toml'), 'utf8')), 'verify_jwt must stay true');

console.log(JSON.stringify({ ok: true, tableSelectDenied: true, claimRpcOk: true, edgeRpcOnly: true, edgeOnlyHotfix: true }, null, 2));
