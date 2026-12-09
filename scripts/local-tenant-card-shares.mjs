#!/usr/bin/env node
/** Local-only: secure tenant card share RPCs (DRAFT_20261209190000). */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing to run against non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

async function user(label) {
  const email = `${label}-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name: label, role: 'broker' } });
  if (error) throw error;
  const client = anon();
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, email, client };
}

function sql(q) {
  return spawnSync('docker', ['exec', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atc', q], { encoding: 'utf8' });
}

async function run() {
  const a = await user('share-a');
  const b = await user('share-b');
  const recipient = await user('share-r');

  const { data: tenant, error } = await admin
    .from('tenants')
    .insert({ manager_id: a.id, full_name: `QA Share ${suffix}`, email: `t-${suffix}@test.local`, phone: '0501111111', id_number: '000000018', bank_account: '123456', notes: 'סוד פנימי' })
    .select('id')
    .single();
  if (error) throw error;

  const created = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile', 'contact'], p_expires_in_days: 7 });
  check('owner_create', !created.error && created.data?.[0]?.token?.length === 64, created.error?.message);
  const { share_id: shareId, token } = created.data[0];

  const stored = sql(`select token_hash = encode(extensions.digest('${token}','sha256'),'hex'), position('${token}' in snapshot::text) from tenant_card_shares where id='${shareId}'`).stdout.trim();
  check('only_hash_stored', stored === 't|0', stored);

  const viewed = await anon().rpc('get_shared_tenant_card', { p_token: token });
  check('anon_view_with_token', !viewed.error && viewed.data?.contact?.email === `t-${suffix}@test.local`, viewed.error?.message);
  const raw = JSON.stringify(viewed.data ?? {});
  check('no_id_number_or_bank', !raw.includes('000000018') && !raw.includes('123456'));
  check('unselected_sections_absent', !('notes' in (viewed.data ?? {})) && !('financial_summary' in (viewed.data ?? {})));

  const wrong = await anon().rpc('get_shared_tenant_card', { p_token: 'f'.repeat(64) });
  check('wrong_token_generic_error', wrong.error?.message === 'share_unavailable', wrong.error?.message);

  const other = await b.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 7 });
  check('other_broker_cannot_create', other.error?.message?.includes('tenant_not_permitted'), other.error?.message);

  const badSection = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['id_number'], p_expires_in_days: 7 });
  check('invalid_section_rejected', badSection.error?.message?.includes('invalid_sections'), badSection.error?.message);
  const badExpiry = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 90 });
  check('expiry_capped_30d', badExpiry.error?.message?.includes('invalid_expiry'), badExpiry.error?.message);
  const anonCreate = await anon().rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 7 });
  check('anon_cannot_create', !!anonCreate.error);

  const listB = await b.client.from('tenant_card_shares').select('id').eq('id', shareId);
  check('other_broker_cannot_list', (listB.data ?? []).length === 0);
  const hashRead = await a.client.from('tenant_card_shares').select('token_hash').eq('id', shareId);
  check('owner_cannot_read_token_hash', !!hashRead.error, JSON.stringify(hashRead.data));
  const listA = await a.client.from('tenant_card_shares').select('id, view_count').eq('id', shareId).single();
  check('owner_list_with_views', listA.data?.view_count === 1, JSON.stringify(listA.data));

  const revokeB = await b.client.rpc('revoke_tenant_card_share', { p_share_id: shareId });
  check('other_broker_cannot_revoke', !!revokeB.error);
  const revoke = await a.client.rpc('revoke_tenant_card_share', { p_share_id: shareId });
  check('owner_revoke', !revoke.error, revoke.error?.message);
  const afterRevoke = await anon().rpc('get_shared_tenant_card', { p_token: token });
  check('revoked_unavailable', afterRevoke.error?.message === 'share_unavailable', afterRevoke.error?.message);

  const restricted = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile', 'notes'], p_expires_in_days: 1, p_recipient_email: recipient.email });
  const rToken = restricted.data?.[0]?.token;
  const rAnon = await anon().rpc('get_shared_tenant_card', { p_token: rToken });
  check('restricted_anon_denied', rAnon.error?.message === 'share_requires_recipient_login', rAnon.error?.message);
  const rOther = await b.client.rpc('get_shared_tenant_card', { p_token: rToken });
  check('restricted_other_user_denied', rOther.error?.message === 'share_requires_recipient_login', rOther.error?.message);
  const rOk = await recipient.client.rpc('get_shared_tenant_card', { p_token: rToken });
  check('restricted_recipient_allowed', !rOk.error && rOk.data?.notes === 'סוד פנימי', rOk.error?.message);
  const unknownRecipient = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 1, p_recipient_email: `nobody-${suffix}@test.local` });
  check('unregistered_recipient_rejected', unknownRecipient.error?.message?.includes('recipient_not_registered'));

  const exp = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 1 });
  sql(`update tenant_card_shares set expires_at = now() - interval '1 minute' where id='${exp.data[0].share_id}'`);
  const expired = await anon().rpc('get_shared_tenant_card', { p_token: exp.data[0].token });
  check('expired_unavailable', expired.error?.message === 'share_unavailable', expired.error?.message);

  const mv = await a.client.rpc('create_tenant_card_share', { p_tenant_id: tenant.id, p_sections: ['profile'], p_expires_in_days: 1 });
  sql(`update tenant_card_shares set max_views = 1 where id='${mv.data[0].share_id}'`);
  await anon().rpc('get_shared_tenant_card', { p_token: mv.data[0].token });
  const second = await anon().rpc('get_shared_tenant_card', { p_token: mv.data[0].token });
  check('max_views_enforced', second.error?.message === 'share_unavailable', second.error?.message);

  const events = await a.client.from('tenant_card_share_events').select('event').eq('share_id', shareId);
  const kinds = (events.data ?? []).map((e) => e.event).sort().join(',');
  check('history_events', kinds === 'created,revoked,viewed', kinds);

  await admin.from('tenants').delete().eq('id', tenant.id);
  for (const u of [a, b, recipient]) await admin.auth.admin.deleteUser(u.id);

  console.table(results);
  const failed = Object.values(results).filter((v) => v !== 'PASS').length;
  console.log(`${Object.keys(results).length - failed}/${Object.keys(results).length} PASS`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
