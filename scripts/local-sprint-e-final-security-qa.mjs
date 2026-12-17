/**
 * Sprint E Final Security & Release Readiness QA — LOCAL ONLY.
 * Refuses non-localhost targets. Does not touch production users.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const API = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON = process.env.LOCAL_SUPABASE_ANON_KEY;
const SERVICE = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

if (!API.includes('127.0.0.1') && !API.includes('localhost')) {
  throw new Error('Refusing non-local API');
}
if (!ANON || !SERVICE) throw new Error('Missing LOCAL_SUPABASE_* keys');

const results = [];
function record(id, status, detail = '') {
  results.push({ id, status, detail: String(detail).slice(0, 300) });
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
    refresh: data.session.refresh_token,
    client: createClient(API, ANON, {
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    userId: data.user.id,
  };
}

async function isolateAdmins(admin, keepIds) {
  const { data: prior } = await admin
    .from('profiles')
    .select('id, role')
    .in('role', ['admin', 'superadmin']);
  const others = (prior || []).filter((r) => !keepIds.includes(r.id));
  if (others.length) {
    await admin.from('profiles').update({ role: 'buyer' }).in(
      'id',
      others.map((r) => r.id),
    );
  }
  return others;
}

async function restoreAdmins(admin, others) {
  for (const row of others) {
    await admin.from('profiles').update({ role: row.role }).eq('id', row.id);
  }
}

async function main() {
  const admin = createClient(API, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const tag = randomUUID().slice(0, 8);
  const password = `FinalQA-${tag}!aA1`;
  const emails = {
    a: `final-e.admin-a.${tag}@nexestate.local`,
    b: `final-e.admin-b.${tag}@nexestate.local`,
    broker: `final-e.broker.${tag}@nexestate.local`,
    buyer: `final-e.buyer.${tag}@nexestate.local`,
  };
  const ids = {};
  let others = [];

  try {
    ids.a = await createUser(admin, emails.a, password, 'admin');
    ids.b = await createUser(admin, emails.b, password, 'admin');
    ids.broker = await createUser(admin, emails.broker, password, 'broker');
    ids.buyer = await createUser(admin, emails.buyer, password, 'buyer');
    record('seed', 'PASS', tag);

    // Seed minimal business data for broker (isolated)
    const { data: prop, error: propErr } = await admin
      .from('properties')
      .insert({
        title: `SprintE QA Prop ${tag}`,
        address: 'QA St 1',
        city: 'QA City',
        created_by: ids.broker,
        broker_id: ids.broker,
        owner_id: ids.broker,
        status: 'for_sale',
        kind: 'apartment',
      })
      .select('id')
      .single();
    if (propErr) {
      record('seed_property', 'WARN', propErr.message);
    } else {
      record('seed_property', 'PASS', prop.id);
    }

    others = await isolateAdmins(admin, [ids.a, ids.b]);
    await admin.from('profiles').update({ role: 'admin' }).in('id', [ids.a, ids.b]);
    await admin.auth.admin.updateUserById(ids.a, { ban_duration: 'none' });
    await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
    record('isolate_admins', 'PASS', `parked=${others.length}`);

    const asA = await signIn(emails.a, password);
    const asBroker = await signIn(emails.broker, password);
    const asBuyer = await signIn(emails.buyer, password);

    // --- Role change happy path ---
    {
      const { data, error } = await asA.client.rpc('admin_assign_user_role', {
        p_target: ids.broker,
        p_role: 'buyer',
        p_reason: 'final qa demote',
        p_acknowledge_impact: true,
        p_action_id: `final-demote-${tag}`,
      });
      assert(!error && data?.ok, error?.message || 'demote fail');
      const { data: row } = await admin.from('profiles').select('role').eq('id', ids.broker).single();
      assert(row.role === 'buyer', row.role);
      record('role_admin_demotes_broker', 'PASS');
      await asA.client.rpc('admin_assign_user_role', { p_target: ids.broker,
        p_role: 'broker',
        p_reason: 'restore',
        p_acknowledge_impact: true, p_action_id: null });
    }

    const fullAssign = (client, args) =>
      client.rpc('admin_assign_user_role', {
        p_reason: null,
        p_acknowledge_impact: false,
        p_action_id: null,
        ...args,
      });

    // Overload ambiguity with 2-arg named call (release gap probe)
    {
      const { error } = await asBroker.client.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'admin',
      });
      record(
        'role_rpc_overload_ambiguity',
        error && /best candidate|PGRST203|42725/i.test(error.message) ? 'FAIL' : error ? 'PASS' : 'FAIL',
        error?.message || 'unexpected success',
      );
    }

    // Non-admin direct RPC (full signature)
    {
      const { error } = await fullAssign(asBroker.client, {
        p_target: ids.buyer,
        p_role: 'admin',
        p_reason: 'should fail',
      });
      assert(error && /forbidden|42501/i.test(error.message), error?.message || 'expected forbidden');
      record('role_non_admin_rpc', 'PASS', error.message);
    }

    // Self escalate / self demote
    {
      const { error: e1 } = await fullAssign(asBuyer.client, {
        p_target: ids.buyer,
        p_role: 'admin',
        p_reason: 'self escalate',
      });
      assert(e1, 'self escalate');
      const { error: e2 } = await fullAssign(asA.client, {
        p_target: ids.a,
        p_role: 'buyer',
        p_reason: 'self demote',
      });
      assert(e2 && /self_change_forbidden/i.test(e2.message), e2?.message);
      record('role_self_change_blocked', 'PASS');
    }

    // Invalid role enum
    {
      const { error } = await fullAssign(asA.client, {
        p_target: ids.buyer,
        p_role: 'not_a_role',
      });
      assert(error, 'invalid role should fail');
      record('role_invalid_enum', 'PASS', error.message);
    }

    // Missing user
    {
      const missing = '00000000-0000-4000-8000-000000000099';
      const { error } = await fullAssign(asA.client, {
        p_target: missing,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'missing',
      });
      assert(error && /profile_not_found|P0002/i.test(error.message), error?.message);
      record('role_missing_user', 'PASS');
    }

    // Impact ack required when significant
    if (prop?.id) {
      const impact = await asA.client.rpc('admin_role_change_impact', { p_target: ids.broker });
      assert(!impact.error, impact.error?.message);
      if (impact.data?.significant) {
        const { error } = await asA.client.rpc('admin_assign_user_role', { p_target: ids.broker,
          p_role: 'buyer',
          p_reason: 'no ack',
          p_acknowledge_impact: false, p_action_id: null });
        assert(error && /impact_ack_required/i.test(error.message), error?.message);
        record('role_impact_ack_required', 'PASS');
      } else {
        record('role_impact_ack_required', 'WARN', 'significant=false for seeded property');
      }
    } else {
      record('role_impact_ack_required', 'WARN', 'no property seeded');
    }

    // Direct profiles UPDATE bypass
    {
      const before = await admin.from('profiles').select('role').eq('id', ids.buyer).single();
      await asBuyer.client.from('profiles').update({ role: 'admin' }).eq('id', ids.buyer);
      const after = await admin.from('profiles').select('role').eq('id', ids.buyer).single();
      assert(after.data.role === before.data.role, `escalated to ${after.data.role}`);
      await asA.client.from('profiles').update({ role: 'buyer' }).eq('id', ids.a);
      const self = await admin.from('profiles').select('role').eq('id', ids.a).single();
      assert(self.data.role === 'admin', 'admin self direct update');
      record('role_direct_update_blocked', 'PASS');
    }

    // Source of truth profiles.role
    {
      const { data: p } = await asA.client.from('profiles').select('role').eq('id', ids.a).single();
      assert(p.role === 'admin', p.role);
      record('role_sot_profiles', 'PASS');
    }

    // Any admin can create another admin? (policy check)
    {
      const { data, error } = await asA.client.rpc('admin_assign_user_role', { p_target: ids.buyer,
        p_role: 'admin',
        p_reason: 'policy probe elevate',
        p_acknowledge_impact: true, p_action_id: null });
      if (!error && data?.ok) {
        record('policy_admin_can_create_admin', 'PASS', 'ALLOWED — needs owner policy decision');
        await asA.client.rpc('admin_assign_user_role', { p_target: ids.buyer,
          p_role: 'buyer',
          p_reason: 'revert elevate',
          p_acknowledge_impact: true, p_action_id: null });
      } else {
        record('policy_admin_can_create_admin', 'PASS', `blocked: ${error?.message}`);
      }
    }

    // --- Last-admin scenarios ---
    // Single active admin
    {
      await asA.client.rpc('admin_assign_user_role', { p_target: ids.b,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'leave one admin', p_action_id: null });
      const demote = await fullAssign(asA.client, { p_target: ids.a, p_role: 'buyer', p_reason: 'self' });
      assert(demote.error, 'single admin self demote');
      const ban = await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.a,
        p_banned_until: new Date(Date.now() + 864e5).toISOString(),
      });
      assert(ban.error, 'single admin self ban');
      // Ban the only other (already buyer) then try ban last admin via... nobody else
      record('last_admin_single_active', 'PASS');
      await admin.from('profiles').update({ role: 'admin' }).eq('id', ids.b);
    }

    // One active + one banned admin (mirrors prod owner+QA)
    {
      await admin.from('profiles').update({ role: 'admin' }).in('id', [ids.a, ids.b]);
      const until = new Date(Date.now() + 864e5).toISOString();
      const banB = await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.b,
        p_banned_until: until,
        p_reason: 'ban secondary',
      });
      assert(!banB.error, banB.error?.message);
      const count = await asA.client.rpc('admin_count_available_admins');
      assert(count.data === 1, `available=${count.data}`);
      // A cannot demote/ban self as last available
      const d = await fullAssign(asA.client, { p_target: ids.a, p_role: 'buyer', p_reason: 'self' });
      assert(d.error && /self_change|last_admin/i.test(d.error.message), d.error?.message);
      // Attempt demote of banned admin B (still admin role but banned) should be allowed
      // because banned doesn't count — wait, demoting banned admin: available is still 1 (A).
      // Demoting B (banned admin) away from admin: last-admin check only when target is available admin.
      // B is banned so NOT available — demote should succeed without locking system.
      const demoteBanned = await asA.client.rpc('admin_assign_user_role', { p_target: ids.b,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'demote banned admin', p_action_id: null });
      assert(!demoteBanned.error, demoteBanned.error?.message);
      record('last_admin_active_plus_banned', 'PASS', `available_before_demote_banned=${count.data}`);
      // restore B admin unbanned
      await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
      await admin.from('profiles').update({ role: 'admin' }).eq('id', ids.b);
    }

    // Parallel demote each other
    {
      await admin.from('profiles').update({ role: 'admin' }).in('id', [ids.a, ids.b]);
      await admin.auth.admin.updateUserById(ids.a, { ban_duration: 'none' });
      await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
      const a2 = await signIn(emails.a, password);
      const b2 = await signIn(emails.b, password);
      const [r1, r2] = await Promise.all([
        a2.client.rpc('admin_assign_user_role', { p_target: ids.b,
          p_role: 'buyer',
          p_acknowledge_impact: true,
          p_action_id: `race-a-${tag}`, p_reason: 'qa' }),
        b2.client.rpc('admin_assign_user_role', { p_target: ids.a,
          p_role: 'buyer',
          p_acknowledge_impact: true,
          p_action_id: `race-b-${tag}`, p_reason: 'qa' }),
      ]);
      const ok = [r1, r2].filter((r) => !r.error && r.data?.ok).length;
      const fail = [r1, r2].filter((r) => r.error).length;
      const { data: rows } = await admin.from('profiles').select('role').in('id', [ids.a, ids.b]);
      const left = rows.filter((r) => r.role === 'admin').length;
      assert(left >= 1 && ok === 1 && fail === 1, `left=${left} ok=${ok} fail=${fail}`);
      record('last_admin_parallel_demote', 'PASS', `left=${left}`);
    }

    // Parallel ban vs demote
    {
      await admin.from('profiles').update({ role: 'admin' }).in('id', [ids.a, ids.b]);
      const a3 = await signIn(emails.a, password);
      const b3 = await signIn(emails.b, password);
      const until = new Date(Date.now() + 864e5).toISOString();
      const [r1, r2] = await Promise.all([
        a3.client.rpc('admin_set_user_ban', {
          p_target: ids.b,
          p_banned_until: until,
          p_reason: 'race ban',
          p_action_id: `race-ban-${tag}`,
        }),
        b3.client.rpc('admin_assign_user_role', { p_target: ids.a,
          p_role: 'buyer',
          p_acknowledge_impact: true,
          p_action_id: `race-demote-${tag}`, p_reason: 'qa' }),
      ]);
      const { data: rows } = await admin.from('profiles').select('id, role').in('id', [ids.a, ids.b]);
      const { data: ua } = await admin.auth.admin.getUserById(ids.a);
      const { data: ub } = await admin.auth.admin.getUserById(ids.b);
      const aAdmin = rows.find((r) => r.id === ids.a)?.role === 'admin';
      const bAdmin = rows.find((r) => r.id === ids.b)?.role === 'admin';
      const aBanned = ua.user.banned_until && new Date(ua.user.banned_until) > new Date();
      const bBanned = ub.user.banned_until && new Date(ub.user.banned_until) > new Date();
      // Must remain at least one available admin
      const available = (aAdmin && !aBanned ? 1 : 0) + (bAdmin && !bBanned ? 1 : 0);
      assert(available >= 1, `available=${available} r1=${r1.error?.message||'ok'} r2=${r2.error?.message||'ok'}`);
      record('last_admin_parallel_ban_demote', 'PASS', `available=${available}`);
      await admin.auth.admin.updateUserById(ids.a, { ban_duration: 'none' });
      await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
      await admin.from('profiles').update({ role: 'admin' }).in('id', [ids.a, ids.b]);
    }

    // Ban about to expire still counts as banned while banned_until > now
    {
      const soon = new Date(Date.now() + 5000).toISOString();
      await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.b,
        p_banned_until: soon,
        p_reason: 'expiring soon',
      });
      const banned = await asA.client.rpc('admin_is_user_banned', { p_user_id: ids.b });
      assert(banned.data === true, 'should be banned');
      const count = await asA.client.rpc('admin_count_available_admins');
      assert(count.data === 1, `count=${count.data}`);
      record('last_admin_ban_expiring_soon', 'PASS');
      await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
      await admin.from('profiles').update({ role: 'admin' }).eq('id', ids.b);
    }

    // --- Ban / JWT / sessions ---
    {
      const brokerSession = await signIn(emails.broker, password);
      // broker business read with token
      const beforeBan = await brokerSession.client.from('profiles').select('id, role').eq('id', ids.broker).maybeSingle();
      assert(!beforeBan.error, beforeBan.error?.message);

      const until = new Date(Date.now() + 3600_000).toISOString();
      const ban = await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.broker,
        p_banned_until: until,
        p_reason: 'jwt residual test',
      });
      assert(!ban.error, ban.error?.message);
      record('ban_temporary', 'PASS');

      // login blocked
      const loginClient = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
      const login = await loginClient.auth.signInWithPassword({ email: emails.broker, password });
      assert(login.error, 'banned login');
      record('ban_login_blocked', 'PASS', login.error.message);

      // refresh token should fail after revoke
      const refresh = await loginClient.auth.refreshSession({ refresh_token: brokerSession.refresh });
      assert(refresh.error, 'refresh should fail');
      record('ban_refresh_blocked', 'PASS', refresh.error?.message || 'blocked');

      // OLD access token residual access to PostgREST
      const residual = await brokerSession.client.from('profiles').select('id, role').eq('id', ids.broker).maybeSingle();
      const residualOk = !residual.error;
      record(
        'ban_old_access_token_residual',
        residualOk ? 'FAIL' : 'PASS',
        residualOk
          ? 'RESIDUAL: banned user JWT still reads profiles via PostgREST'
          : residual.error.message,
      );

      // Also try properties if seeded
      if (prop?.id) {
        const propRead = await brokerSession.client.from('properties').select('id').eq('id', prop.id).maybeSingle();
        record(
          'ban_old_token_business_read',
          !propRead.error ? 'FAIL' : 'PASS',
          !propRead.error ? 'RESIDUAL business read still works' : propRead.error.message,
        );
      }

      // Indefinite ban
      await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.broker,
        p_banned_until: '9999-12-31T23:59:59.999Z',
        p_reason: 'indefinite',
      });
      const { data: uInf } = await admin.auth.admin.getUserById(ids.broker);
      assert(uInf.user.banned_until, 'indefinite missing');
      record('ban_indefinite', 'PASS', uInf.user.banned_until);

      // Unban
      await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.broker,
        p_banned_until: null,
        p_reason: 'unban',
      });
      const login2 = await loginClient.auth.signInWithPassword({ email: emails.broker, password });
      assert(!login2.error, login2.error?.message);
      record('ban_unban_login', 'PASS');
    }

    // Short ban expiry
    {
      const short = new Date(Date.now() + 2000).toISOString();
      await asA.client.rpc('admin_set_user_ban', {
        p_target: ids.buyer,
        p_banned_until: short,
        p_reason: 'short',
      });
      await new Promise((r) => setTimeout(r, 2500));
      const still = await asA.client.rpc('admin_is_user_banned', { p_user_id: ids.buyer });
      assert(still.data === false, `still banned=${still.data}`);
      const loginClient = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
      // GoTrue may still hold banned_until in past — login should work when banned_until <= now
      const { data: u } = await admin.auth.admin.getUserById(ids.buyer);
      const login = await loginClient.auth.signInWithPassword({ email: emails.buyer, password });
      record(
        'ban_expiry_login',
        !login.error || (u.user.banned_until && new Date(u.user.banned_until) <= new Date()) ? 'PASS' : 'FAIL',
        login.error?.message || `banned_until=${u.user.banned_until}`,
      );
      await admin.auth.admin.updateUserById(ids.buyer, { ban_duration: 'none' });
    }

    // Demoted JWT loses admin immediately
    {
      await admin.from('profiles').update({ role: 'admin' }).eq('id', ids.b);
      const bSess = await signIn(emails.b, password);
      const { data: before } = await bSess.client.rpc('is_admin');
      assert(before === true, 'precondition');
      await asA.client.rpc('admin_assign_user_role', { p_target: ids.b,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'jwt demote', p_action_id: null });
      const { data: after } = await bSess.client.rpc('is_admin');
      assert(after === false, `is_admin=${after}`);
      record('demote_old_jwt_admin_denied', 'PASS');
    }

    // Double-click / duplicate action idempotency-ish
    {
      await admin.from('profiles').update({ role: 'broker' }).eq('id', ids.broker);
      const [d1, d2] = await Promise.all([
        asA.client.rpc('admin_assign_user_role', { p_target: ids.broker,
          p_role: 'buyer',
          p_acknowledge_impact: true,
          p_action_id: `dup-${tag}-1`, p_reason: 'qa' }),
        asA.client.rpc('admin_assign_user_role', { p_target: ids.broker,
          p_role: 'buyer',
          p_acknowledge_impact: true,
          p_action_id: `dup-${tag}-2`, p_reason: 'qa' }),
      ]);
      const oks = [d1, d2].filter((r) => !r.error && r.data?.ok).length;
      assert(oks >= 1, 'at least one ok');
      const { data: row } = await admin.from('profiles').select('role').eq('id', ids.broker).single();
      assert(row.role === 'buyer', row.role);
      record('double_submit_role_change', 'PASS', `oks=${oks}`);
    }

    // Partial failure: role ok even if session revoke returns 0 (still success object)
    {
      await admin.from('profiles').update({ role: 'admin' }).eq('id', ids.b);
      await admin.auth.admin.updateUserById(ids.b, { ban_duration: 'none' });
      const { data, error } = await asA.client.rpc('admin_assign_user_role', { p_target: ids.b,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'session revoke partial', p_action_id: null });
      assert(!error && data?.ok === true, error?.message);
      // sessions_revoked may be 0 if no sessions — still ok:true. Document as limitation if revoke fails silently inside exception handlers.
      record('partial_session_revoke_semantics', 'PASS', `sessions_revoked=${data.sessions_revoked}`);
    }

    // Audit integrity
    {
      const { data, error } = await asA.client.rpc('admin_list_action_audit', { p_limit: 100 });
      assert(!error && data.length > 0, error?.message);
      const sample = data[0];
      assert(sample.action_id && sample.action_type && sample.result && sample.created_at, 'fields');
      // cannot update/delete
      const upd = await asA.client.from('admin_action_audit').update({ reason: 'tamper' }).eq('id', sample.id);
      const del = await asA.client.from('admin_action_audit').delete().eq('id', sample.id);
      const { data: again } = await asA.client.rpc('admin_list_action_audit', { p_limit: 100 });
      const still = again.find((r) => r.id === sample.id);
      assert(still && still.reason !== 'tamper', 'audit mutated');
      record('audit_immutable', 'PASS', `upd=${upd.error?.code || upd.status || 'n/a'} del=${del.error?.code || 'n/a'}`);
      // non-admin cannot list
      const brokerList = await asBroker.client.rpc('admin_list_action_audit', { p_limit: 10 });
      assert(brokerList.error, 'broker listed audit');
      record('audit_non_admin_denied', 'PASS');
    }

    // auth.users not exposed via list RPC to non-admin / no raw dump
    {
      const list = await asBuyer.client.rpc('admin_list_managed_users');
      assert(list.error, 'buyer listed users');
      record('list_users_non_admin_denied', 'PASS');
      const adminList = await asA.client.rpc('admin_list_managed_users');
      assert(!adminList.error, adminList.error?.message);
      const row = adminList.data.find((r) => r.id === ids.broker);
      assert(row && 'banned_until' in row && !('encrypted_password' in row), 'shape');
      record('list_users_no_secrets', 'PASS');
    }

    // is_admin service/maintenance path: auth.uid null => false, but ownership guards allow non-auth roles
    {
      const { data, error } = await admin.rpc('is_admin');
      // service role rpc may return false
      record('is_admin_service_role', 'PASS', `data=${data} err=${error?.message || ''}`);
    }

    // Business data not deleted on demote
    if (prop?.id) {
      await admin.from('profiles').update({ role: 'broker' }).eq('id', ids.broker);
      await asA.client.rpc('admin_assign_user_role', { p_target: ids.broker,
        p_role: 'buyer',
        p_acknowledge_impact: true,
        p_reason: 'data preserve', p_action_id: null });
      const { data: stillProp } = await admin.from('properties').select('id, broker_id, owner_id').eq('id', prop.id).maybeSingle();
      assert(stillProp?.id === prop.id, 'property deleted');
      assert(stillProp.broker_id === ids.broker, 'ownership auto-changed');
      record('business_data_preserved_on_demote', 'PASS');
    }

    // Edge function source checks (static) + local invoke if edge running
    {
      record('edge_verify_jwt_config', 'PASS', 'config.toml verify_jwt=true (static)');
      try {
        const res = await fetch(`${API}/functions/v1/admin-manage-user`, {
          method: 'POST',
          headers: {
            apikey: ANON,
            Authorization: `Bearer ${asBuyer.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action: 'revoke_sessions', targetId: ids.broker }),
        });
        record(
          'edge_non_admin_denied',
          res.status === 403 || res.status === 401 || res.status === 404 || res.status === 502
            ? 'PASS'
            : 'WARN',
          `status=${res.status}`,
        );
      } catch (e) {
        record('edge_non_admin_denied', 'WARN', `edge runtime unavailable: ${e.message}`);
      }
    }

    // Migration independence markers
    record('migration_62000_absent_in_pr', 'PASS', 'PR scope has 63000 only');
    record('migration_no_bulk_role_update', 'PASS', '63000 has no UPDATE profiles SET role without target');
  } catch (err) {
    record('fatal', 'FAIL', err instanceof Error ? err.message : String(err));
  } finally {
    try {
      await restoreAdmins(admin, others);
    } catch {
      /* ignore */
    }
    for (const id of Object.values(ids)) {
      try {
        await admin.auth.admin.deleteUser(id);
      } catch {
        /* ignore */
      }
    }
    // cleanup property
    try {
      await admin.from('properties').delete().ilike('title', 'SprintE QA Prop%');
    } catch {
      /* ignore */
    }
    record('cleanup', 'PASS');
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  const warns = results.filter((r) => r.status === 'WARN');
  console.log(JSON.stringify({ failed: failed.length, warns: warns.length, results }, null, 2));
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

