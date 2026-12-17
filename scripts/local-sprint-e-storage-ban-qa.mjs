/** LOCAL ONLY — banned JWT vs storage.objects RESTRICTIVE gate. */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const API = LOCAL_API_URL;
const ANON = LOCAL_ANON_KEY;
const SERVICE = LOCAL_SERVICE_ROLE_KEY;
if (!API.includes('127.0.0.1')) throw new Error('non-local');

const admin = createClient(API, SERVICE, { auth: { persistSession: false } });
const tag = randomUUID().slice(0, 8);
const password = `Store-${tag}!aA1`;
const email = `store.${tag}@nexestate.local`;
const aEmail = `store.admin.${tag}@nexestate.local`;

const { data: u, error: ue } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { role: 'broker' },
});
if (ue) throw ue;
await admin.from('profiles').upsert({ id: u.user.id, email, full_name: 'store', role: 'broker' });

const { data: a, error: ae } = await admin.auth.admin.createUser({
  email: aEmail,
  password,
  email_confirm: true,
  user_metadata: { role: 'admin' },
});
if (ae) throw ae;
await admin.from('profiles').upsert({ id: a.user.id, email: aEmail, full_name: 'a', role: 'admin' });

const raw = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
const brokerSign = await raw.auth.signInWithPassword({ email, password });
const token = brokerSign.data.session.access_token;
const broker = createClient(API, ANON, {
  global: { headers: { Authorization: `Bearer ${token}` } },
  auth: { persistSession: false, autoRefreshToken: false },
});
const adminSign = await raw.auth.signInWithPassword({ email: aEmail, password });
const asAdmin = createClient(API, ANON, {
  global: { headers: { Authorization: `Bearer ${adminSign.data.session.access_token}` } },
  auth: { persistSession: false, autoRefreshToken: false },
});

await asAdmin.rpc('admin_set_user_ban', {
  p_target: u.user.id,
  p_banned_until: new Date(Date.now() + 36e5).toISOString(),
  p_reason: 'storage',
});

const buckets = ['property-media', 'property_media', 'avatars', 'documents'];
let listed = false;
for (const b of buckets) {
  const list = await broker.storage.from(b).list('', { limit: 1 });
  if (!list.error || !/not found|does not exist/i.test(list.error.message)) {
    console.log('bucket', b, 'list_err', list.error?.message || null, 'len', (list.data || []).length);
    const up = await broker.storage.from(b).upload(`qa/${tag}.txt`, new Blob(['x']), { upsert: true });
    console.log('bucket', b, 'upload_err', up.error?.message || null, 'path', up.data?.path || null);
    listed = true;
    break;
  }
}
if (!listed) console.log('WARN no known storage bucket; policy still applied on storage.objects');
console.log('DONE');
