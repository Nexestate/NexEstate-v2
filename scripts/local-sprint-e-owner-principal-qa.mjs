/**
 * Owner Principal policy QA — LOCAL ONLY.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const API = LOCAL_API_URL;
const ANON = LOCAL_ANON_KEY;
const SERVICE = LOCAL_SERVICE_ROLE_KEY;
if (!API.includes('127.0.0.1')) throw new Error('non-local');

const results = [];
function record(id, status, detail = '') {
  results.push({ id, status, detail: String(detail).slice(0, 400) });
  console.log(`${status === 'PASS' ? '✓' : status === 'FAIL' ? '✗' : '•'} ${id}${detail ? ` — ${detail}` : ''}`);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function createUser(admin, email, password, role) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: email.split('@')[0], role },
  });
  if (error) throw error;
  await admin.from('profiles').upsert({
    id: data.user.id,
    email,
    full_name: email.split('@')[0],
    role,
  });
  return data.user.id;
}

async function signIn(email, password) {
  const raw = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await raw.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return {
    token: data.session.access_token,
    client: createClient(API, ANON, {
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    userId: data.user.id,
  };
}

async function main() {
  const admin = createClient(API, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const tag = randomUUID().slice(0, 8);
  const password = `OwnerQA-${tag}!aA1`;
  const emails = {
    owner: `own.owner.${tag}@nexestate.local`,
    admin: `own.admin.${tag}@nexestate.local`,
    admin2: `own.admin2.${tag}@nexestate.local`,
    broker: `own.broker.${tag}@nexestate.local`,
    buyer: `own.buyer.${tag}@nexestate.local`,
  };
  const ids = {};

  try {
    // Clear any prior owner row for isolated local QA (local DB only).
    await admin.from('platform_owner_principal').delete().eq('id', true);

    ids.owner = await createUser(admin, emails.owner, password, 'admin');
    ids.admin = await createUser(admin, emails.admin, password, 'admin');
    ids.admin2 = await createUser(admin, emails.admin2, password, 'admin');
    ids.broker = await createUser(admin, emails.broker, password, 'broker');
    ids.buyer = await createUser(admin, emails.buyer, password, 'buyer');
    record('seed', 'PASS', tag);

    const asAdmin = await signIn(emails.admin, password);

    // --- Before bootstrap: admin mgmt fails safely; broker mgmt works ---
    {
      const promote = await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.broker,
        p_role: 'admin',
        p_reason: 'pre-bootstrap promote',
        p_acknowledge_impact: true,
      });
      record(
        'pre_bootstrap_promote_admin',
        promote.error && /owner_principal_required/i.test(promote.error.message) ? 'PASS' : 'FAIL',
        promote.error?.message || JSON.stringify(promote.data),
      );

      const demoteAdmin = await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.admin2,
        p_role: 'buyer',
        p_reason: 'pre-bootstrap demote',
        p_acknowledge_impact: true,
      });
      record(
        'pre_bootstrap_demote_admin',
        demoteAdmin.error && /owner_principal_required/i.test(demoteAdmin.error.message) ? 'PASS' : 'FAIL',
        demoteAdmin.error?.message || JSON.stringify(demoteAdmin.data),
      );

      const banAdmin = await asAdmin.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: new Date(Date.now() + 36e5).toISOString(),
        p_reason: 'pre-bootstrap ban admin',
      });
      record(
        'pre_bootstrap_ban_admin',
        banAdmin.error && /owner_principal_required/i.test(banAdmin.error.message) ? 'PASS' : 'FAIL',
        banAdmin.error?.message || JSON.stringify(banAdmin.data),
      );

      const brokerRole = await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'broker',
        p_reason: 'pre-bootstrap broker ok',
        p_acknowledge_impact: true,
      });
      record(
        'pre_bootstrap_manage_broker',
        !brokerRole.error && brokerRole.data?.new_role === 'broker' ? 'PASS' : 'FAIL',
        brokerRole.error?.message || JSON.stringify(brokerRole.data),
      );
      await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'buyer',
        p_reason: 'restore buyer',
        p_acknowledge_impact: true,
      });
    }

    // --- Authenticated bootstrap forbidden ---
    {
      const bootFe = await asAdmin.client.rpc('admin_bootstrap_owner_principal', {
        p_user_id: ids.owner,
        p_reason: 'should fail',
      });
      record(
        'bootstrap_from_jwt_forbidden',
        bootFe.error ? 'PASS' : 'FAIL',
        bootFe.error?.message || 'unexpected success',
      );
    }

    // --- Direct table write forbidden for authenticated ---
    {
      const { error } = await asAdmin.client.from('platform_owner_principal').upsert({
        id: true,
        user_id: ids.admin,
      });
      record('direct_owner_table_write', error ? 'PASS' : 'FAIL', error?.message || 'wrote');
    }

    // --- Service bootstrap ---
    {
      const boot = await admin.rpc('admin_bootstrap_owner_principal', {
        p_user_id: ids.owner,
        p_reason: 'local qa bootstrap',
      });
      record('bootstrap_ok', !boot.error && boot.data?.ok ? 'PASS' : 'FAIL', boot.error?.message || JSON.stringify(boot.data));

      const boot2 = await admin.rpc('admin_bootstrap_owner_principal', {
        p_user_id: ids.admin,
        p_reason: 'repeat',
      });
      record(
        'bootstrap_repeat_blocked',
        boot2.error && /owner_principal_already_set/i.test(boot2.error.message) ? 'PASS' : 'FAIL',
        boot2.error?.message || JSON.stringify(boot2.data),
      );

      // Parallel-ish second attempt
      const [a, b] = await Promise.all([
        admin.rpc('admin_bootstrap_owner_principal', { p_user_id: ids.admin, p_reason: 'p1' }),
        admin.rpc('admin_bootstrap_owner_principal', { p_user_id: ids.admin2, p_reason: 'p2' }),
      ]);
      record(
        'bootstrap_parallel_blocked',
        a.error && b.error ? 'PASS' : 'FAIL',
        `${a.error?.message || 'a ok'} | ${b.error?.message || 'b ok'}`,
      );
    }

    const asOwner = await signIn(emails.owner, password);
    const asAdminFresh = await signIn(emails.admin, password);

    // --- Regular admin cannot promote / ban admin / revoke owner ---
    {
      const promote = await asAdminFresh.client.rpc('admin_assign_user_role', {
        p_target: ids.broker,
        p_role: 'admin',
        p_reason: 'regular promote',
        p_acknowledge_impact: true,
      });
      record(
        'regular_promote_admin',
        promote.error && /owner_principal_only/i.test(promote.error.message) ? 'PASS' : 'FAIL',
        promote.error?.message || JSON.stringify(promote.data),
      );

      const banAdm = await asAdminFresh.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: new Date(Date.now() + 36e5).toISOString(),
        p_reason: 'regular ban admin',
      });
      record(
        'regular_ban_admin',
        banAdm.error && /owner_principal_only/i.test(banAdm.error.message) ? 'PASS' : 'FAIL',
        banAdm.error?.message || JSON.stringify(banAdm.data),
      );

      const revokeOwner = await asAdminFresh.client.rpc('admin_force_revoke_sessions', {
        p_target: ids.owner,
        p_reason: 'regular revoke owner',
      });
      record(
        'regular_revoke_owner',
        revokeOwner.error && /owner_principal_protected/i.test(revokeOwner.error.message) ? 'PASS' : 'FAIL',
        revokeOwner.error?.message || JSON.stringify(revokeOwner.data),
      );

      const touchOwnerRole = await asAdminFresh.client.rpc('admin_assign_user_role', {
        p_target: ids.owner,
        p_role: 'buyer',
        p_reason: 'touch owner',
        p_acknowledge_impact: true,
      });
      record(
        'regular_change_owner_role',
        touchOwnerRole.error && /owner_principal_protected|self_change/i.test(touchOwnerRole.error.message)
          ? 'PASS'
          : 'FAIL',
        touchOwnerRole.error?.message || JSON.stringify(touchOwnerRole.data),
      );
    }

    // --- Owner manages other admin ---
    {
      const promote = await asOwner.client.rpc('admin_assign_user_role', {
        p_target: ids.broker,
        p_role: 'admin',
        p_reason: 'owner promote',
        p_acknowledge_impact: true,
      });
      record(
        'owner_promote_admin',
        !promote.error && promote.data?.new_role === 'admin' ? 'PASS' : 'FAIL',
        promote.error?.message || JSON.stringify(promote.data),
      );

      const demote = await asOwner.client.rpc('admin_assign_user_role', {
        p_target: ids.broker,
        p_role: 'broker',
        p_reason: 'owner demote',
        p_acknowledge_impact: true,
      });
      record(
        'owner_demote_admin',
        !demote.error && demote.data?.new_role === 'broker' ? 'PASS' : 'FAIL',
        demote.error?.message || JSON.stringify(demote.data),
      );

      const ban = await asOwner.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: new Date(Date.now() + 36e5).toISOString(),
        p_reason: 'owner ban admin',
      });
      record('owner_ban_admin', !ban.error && ban.data?.ok ? 'PASS' : 'FAIL', ban.error?.message || JSON.stringify(ban.data));
      await asOwner.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: null,
        p_reason: 'owner unban admin',
      });
    }

    // --- Owner cannot act on self ---
    {
      const selfRole = await asOwner.client.rpc('admin_assign_user_role', {
        p_target: ids.owner,
        p_role: 'buyer',
        p_reason: 'self demote',
        p_acknowledge_impact: true,
      });
      record(
        'owner_self_demote',
        selfRole.error && /self_change_forbidden|owner_principal_protected/i.test(selfRole.error.message)
          ? 'PASS'
          : 'FAIL',
        selfRole.error?.message || JSON.stringify(selfRole.data),
      );
      const selfBan = await asOwner.client.rpc('admin_set_user_ban', {
        p_target: ids.owner,
        p_banned_until: new Date(Date.now() + 36e5).toISOString(),
        p_reason: 'self ban',
      });
      record(
        'owner_self_ban',
        selfBan.error && /self_ban_forbidden|owner_principal_protected/i.test(selfBan.error.message)
          ? 'PASS'
          : 'FAIL',
        selfBan.error?.message || JSON.stringify(selfBan.data),
      );
    }

    // --- Superadmin path: treat as privileged — create local superadmin target ---
    {
      await admin.from('profiles').update({ role: 'superadmin' }).eq('id', ids.admin2);
      const regularTouch = await asAdminFresh.client.rpc('admin_assign_user_role', {
        p_target: ids.admin2,
        p_role: 'broker',
        p_reason: 'touch superadmin',
        p_acknowledge_impact: true,
      });
      record(
        'regular_touch_superadmin',
        regularTouch.error && /owner_principal_only/i.test(regularTouch.error.message) ? 'PASS' : 'FAIL',
        regularTouch.error?.message || JSON.stringify(regularTouch.data),
      );
      const ownerTouch = await asOwner.client.rpc('admin_assign_user_role', {
        p_target: ids.admin2,
        p_role: 'admin',
        p_reason: 'owner manages former superadmin',
        p_acknowledge_impact: true,
      });
      record(
        'owner_manage_superadmin',
        !ownerTouch.error ? 'PASS' : 'FAIL',
        ownerTouch.error?.message || JSON.stringify(ownerTouch.data),
      );
    }

    // --- Transfer recovery ---
    {
      const transfer = await admin.rpc('admin_transfer_owner_principal', {
        p_new_user_id: ids.admin,
        p_reason: 'local recovery transfer qa',
      });
      record(
        'transfer_owner_ok',
        !transfer.error && transfer.data?.user_id === ids.admin ? 'PASS' : 'FAIL',
        transfer.error?.message || JSON.stringify(transfer.data),
      );
      // restore owner for cleanliness
      await admin.rpc('admin_transfer_owner_principal', {
        p_new_user_id: ids.owner,
        p_reason: 'restore owner after transfer qa',
      });
    }

    // --- List flag ---
    {
      const list = await asOwner.client.rpc('admin_list_managed_users');
      const row = (list.data || []).find((r) => r.id === ids.owner);
      record('list_owner_flag', row?.is_owner_principal === true ? 'PASS' : 'FAIL', JSON.stringify(row));
    }

    // --- Broker/Buyer regression smoke ---
    {
      const broker = await signIn(emails.broker, password);
      const buyer = await signIn(emails.buyer, password);
      const bp = await broker.client.from('profiles').select('id').eq('id', ids.broker).maybeSingle();
      const by = await buyer.client.from('profiles').select('id').eq('id', ids.buyer).maybeSingle();
      record('broker_read_own', !bp.error && bp.data ? 'PASS' : 'FAIL', bp.error?.message);
      record('buyer_read_own', !by.error && by.data ? 'PASS' : 'FAIL', by.error?.message);
    }
  } catch (err) {
    record('fatal', 'FAIL', err.stack || err.message);
  }

  const fails = results.filter((r) => r.status === 'FAIL');
  console.log('\n--- summary ---');
  console.log(`PASS=${results.filter((r) => r.status === 'PASS').length} FAIL=${fails.length}`);
  if (fails.length) {
    for (const f of fails) console.log(`FAIL ${f.id}: ${f.detail}`);
    process.exitCode = 1;
  }
}

main();
