#!/usr/bin/env node
/**
 * Parallel convert_lead_to_client RPC — must yield one client id.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const suffix = randomBytes(3).toString('hex');
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = `conc-${suffix}@test.local`;
const pw = 'LocalTest!2026Aa';

const { data: u } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
const brokerId = u.user.id;
const { data: lead, error: le } = await admin
  .from('leads')
  .insert({ broker_id: brokerId, full_name: 'Concurrent', phone: '0501111111', status: 'new' })
  .select('id')
  .single();
if (le) {
  console.error('setup failed', le.message);
  process.exit(1);
}

const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY);
await client.auth.signInWithPassword({ email, password: pw });

const results = await Promise.all(
  Array.from({ length: 8 }, () =>
    client.rpc('convert_lead_to_client', { p_lead_id: lead.id, p_mode: 'new', p_client_id: null }),
  ),
);

const ids = new Set();
let errors = 0;
for (const r of results) {
  if (r.error) errors += 1;
  else if (r.data?.client_id) ids.add(r.data.client_id);
}
const { count } = await admin
  .from('clients')
  .select('id', { count: 'exact', head: true })
  .eq('broker_id', brokerId);

await admin.from('leads').delete().eq('id', lead.id);
await admin.from('clients').delete().eq('broker_id', brokerId);
await admin.auth.admin.deleteUser(brokerId);

const ok = ids.size === 1 && (count ?? 0) === 1;
console.log(ok ? 'PASS  concurrent_convert_single_client' : `FAIL ids=${ids.size} clients=${count} errors=${errors}`);
process.exit(ok ? 0 : 1);