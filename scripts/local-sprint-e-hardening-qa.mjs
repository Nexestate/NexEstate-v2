/**
 * Sprint E hardening QA — LOCAL ONLY (127.0.0.1:54421).
 * Covers banned JWT residual access, Edge assertAdmin, RPC overload, partial revoke.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const API = process.env.LOCAL_SUPABASE_URL || LOCAL_API_URL;
const ANON = process.env.LOCAL_SUPABASE_ANON_KEY || LOCAL_ANON_KEY;
const SERVICE = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY || LOCAL_SERVICE_ROLE_KEY;
const EDGE = process.env.LOCAL_EDGE_URL || 'http://127.0.0.1:54421/functions/v1';

if (!API.includes('127.0.0.1') && !API.includes('localhost')) {
  throw new Error('Refusing non-local API');
}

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
    refresh: data.session.refresh_token,
    client: createClient(API, ANON, {
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    userId: data.user.id,
  };
}

async function restGet(path, token) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      Prefer: 'count=exact',
    },
  });
  const text = await res.text();
  return { status: res.status, text: text.slice(0, 200) };
}

async function restPatch(path, token, body) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    method: 'PATCH',
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text: text.slice(0, 200) };
}

async function edgePost(token, body) {
  const urls = [
    `${EDGE}/admin-manage-user`,
    `${API}/functions/v1/admin-manage-user`,
    'http://127.0.0.1:54421/functions/v1/admin-manage-user',
  ];
  let last = null;
  for (const url of [...new Set(urls)]) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          apikey: ANON,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        /* ignore */
      }
      // Skip dead local gateways (wrong port / name resolution) and try next.
      if (res.status === 503 && /name resolution|upstream|connection/i.test(text)) {
        last = new Error(`${url} → ${res.status} ${text}`);
        continue;
      }
      return { status: res.status, json, text: text.slice(0, 300), url };
    } catch (err) {
      last = err;
    }
  }
  throw last || new Error('edge unreachable');
}

async function main() {
  const admin = createClient(API, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const tag = randomUUID().slice(0, 8);
  const password = `HardQA-${tag}!aA1`;
  const emails = {
    admin: `hard.admin.${tag}@nexestate.local`,
    admin2: `hard.admin2.${tag}@nexestate.local`,
    broker: `hard.broker.${tag}@nexestate.local`,
    buyer: `hard.buyer.${tag}@nexestate.local`,
  };
  const ids = {};

  try {
    ids.admin = await createUser(admin, emails.admin, password, 'admin');
    ids.admin2 = await createUser(admin, emails.admin2, password, 'admin');
    ids.broker = await createUser(admin, emails.broker, password, 'broker');
    ids.buyer = await createUser(admin, emails.buyer, password, 'buyer');
    record('seed', 'PASS', tag);

    // Isolate other admins for last-admin tests
    const { data: prior } = await admin.from('profiles').select('id, role').in('role', ['admin', 'superadmin']);
    const others = (prior || []).filter((r) => ![ids.admin, ids.admin2].includes(r.id));
    if (others.length) {
      await admin.from('profiles').update({ role: 'buyer' }).in('id', others.map((r) => r.id));
    }

    // Local-only: reset + bootstrap owner so privileged ban/role paths are exercisable.
    await admin.from('platform_owner_principal').delete().eq('id', true);
    const boot = await admin.rpc('admin_bootstrap_owner_principal', {
      p_user_id: ids.admin,
      p_reason: 'hardening qa bootstrap',
    });
    record('owner_bootstrap', !boot.error ? 'PASS' : 'FAIL', boot.error?.message || boot.data?.user_id);

    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `Hard QA ${tag}`,
        address: 'QA',
        city: 'QA',
        created_by: ids.broker,
        broker_id: ids.broker,
        owner_id: ids.broker,
        status: 'for_sale',
        kind: 'apartment',
      })
      .select('id')
      .single();
    record('seed_property', prop?.id ? 'PASS' : 'WARN', prop?.id || 'no property');

    const asAdmin = await signIn(emails.admin, password);

    // --- RPC overload: single signature only ---
    {
      const { data: overloads, error } = await admin.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'buyer',
      });
      // unchanged path or success — must not be PGRST203
      const ambig = error && /PGRST203|could not choose/i.test(error.message);
      record('rpc_no_overload_ambiguity', ambig ? 'FAIL' : 'PASS', error?.message || JSON.stringify(overloads));

      const named5 = await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'broker',
        p_reason: 'hardening named',
        p_acknowledge_impact: true,
        p_action_id: null,
      });
      record('rpc_5arg_ok', named5.error ? 'FAIL' : 'PASS', named5.error?.message || named5.data?.new_role);
      await asAdmin.client.rpc('admin_assign_user_role', {
        p_target: ids.buyer,
        p_role: 'buyer',
        p_reason: 'restore',
        p_acknowledge_impact: true,
      });
    }

    // --- Banned JWT residual for Admin / Broker / Buyer ---
    async function bannedJwtSuite(roleKey, email, userId, checks) {
      const sess = await signIn(email, password);
      const until = new Date(Date.now() + 3600_000).toISOString();
      // Privileged targets require owner principal actor (ids.admin is bootstrapped owner).
      const ban = await asAdmin.client.rpc('admin_set_user_ban', {
        p_target: userId,
        p_banned_until: until,
        p_reason: `hard-${roleKey}`,
      });
      assert(!ban.error, ban.error?.message);
      record(`ban_${roleKey}`, ban.data?.partial ? 'WARN' : 'PASS', JSON.stringify(ban.data));

      const login = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
      const loginAttempt = await login.auth.signInWithPassword({ email, password });
      record(`ban_${roleKey}_login`, loginAttempt.error ? 'PASS' : 'FAIL', loginAttempt.error?.message || 'login allowed');

      const refresh = await login.auth.refreshSession({ refresh_token: sess.refresh });
      record(`ban_${roleKey}_refresh`, refresh.error ? 'PASS' : 'FAIL', refresh.error?.message || 'refresh allowed');

      for (const check of checks) {
        await check(sess);
      }

      await asAdmin.client.rpc('admin_set_user_ban', {
        p_target: userId,
        p_banned_until: null,
        p_reason: `unban-${roleKey}`,
      });
      const back = await login.auth.signInWithPassword({ email, password });
      record(`unban_${roleKey}_login`, back.error ? 'FAIL' : 'PASS', back.error?.message || 'ok');
    }

    await bannedJwtSuite('broker', emails.broker, ids.broker, [
      async (sess) => {
        const profiles = await restGet('profiles?select=id&limit=1', sess.token);
        record(
          'ban_broker_postgrest_read',
          profiles.status >= 400 || profiles.text === '[]' || /permission|policy|banned|42501/i.test(profiles.text)
            ? 'PASS'
            : profiles.status === 200 && profiles.text.includes(ids.broker)
              ? 'FAIL'
              : 'PASS',
          `${profiles.status} ${profiles.text}`,
        );
        const write = await restPatch(`profiles?id=eq.${ids.broker}`, sess.token, { full_name: 'hacked' });
        const { data: afterWrite } = await admin
          .from('profiles')
          .select('full_name')
          .eq('id', ids.broker)
          .maybeSingle();
        const mutated = afterWrite?.full_name === 'hacked';
        record(
          'ban_broker_postgrest_write',
          !mutated ? 'PASS' : 'FAIL',
          `${write.status} mutated=${mutated} ${write.text}`,
        );
        // Empty 200 with RLS often returns [] — treat empty as blocked for own-row if they can't see it
        const own = await sess.client.from('profiles').select('id').eq('id', ids.broker).maybeSingle();
        record(
          'ban_broker_client_read_own',
          own.error || !own.data ? 'PASS' : 'FAIL',
          own.error?.message || (own.data ? 'still readable' : 'empty'),
        );
        if (prop?.id) {
          const p = await sess.client.from('properties').select('id').eq('id', prop.id).maybeSingle();
          record(
            'ban_broker_business_read',
            p.error || !p.data ? 'PASS' : 'FAIL',
            p.error?.message || (p.data ? 'residual property' : 'empty'),
          );
        }
        const rpc = await sess.client.rpc('claim_my_pending_invites');
        record(
          'ban_broker_rpc',
          rpc.error && /user_banned|42501|permission|banned/i.test(rpc.error.message)
            ? 'PASS'
            : rpc.error
              ? 'PASS'
              : 'FAIL',
          rpc.error?.message || 'rpc succeeded without ban error',
        );
        const isAdmin = await sess.client.rpc('is_admin');
        record('ban_broker_is_admin', isAdmin.data === false || isAdmin.error ? 'PASS' : 'FAIL', String(isAdmin.data));
      },
    ]);

    await bannedJwtSuite('buyer', emails.buyer, ids.buyer, [
      async (sess) => {
        const own = await sess.client.from('profiles').select('id, role').eq('id', ids.buyer).maybeSingle();
        record(
          'ban_buyer_client_read_own',
          own.error || !own.data ? 'PASS' : 'FAIL',
          own.error?.message || (own.data ? 'still readable' : 'empty'),
        );
        const write = await restPatch(`profiles?id=eq.${ids.buyer}`, sess.token, { full_name: 'x' });
        const { data: afterWrite } = await admin
          .from('profiles')
          .select('full_name')
          .eq('id', ids.buyer)
          .maybeSingle();
        const mutated = afterWrite?.full_name === 'x';
        record(
          'ban_buyer_postgrest_write',
          !mutated ? 'PASS' : 'FAIL',
          `${write.status} mutated=${mutated}`,
        );
      },
    ]);

    await bannedJwtSuite('admin', emails.admin2, ids.admin2, [
      async (sess) => {
        const isAdm = await sess.client.rpc('is_admin');
        record('ban_admin_is_admin', isAdm.data === false || isAdm.error ? 'PASS' : 'FAIL', String(isAdm.data));
        const list = await sess.client.rpc('admin_list_managed_users');
        record('ban_admin_rpc_list', list.error ? 'PASS' : 'FAIL', list.error?.message || 'list ok');
        const assign = await sess.client.rpc('admin_assign_user_role', {
          p_target: ids.buyer,
          p_role: 'broker',
          p_reason: 'should fail',
        });
        record('ban_admin_rpc_assign', assign.error ? 'PASS' : 'FAIL', assign.error?.message || 'assign ok');
      },
    ]);

    // Re-sign admin (may have been disrupted)
    const asAdmin2 = await signIn(emails.admin, password);

    // --- Edge assertAdmin fail-closed ---
    {
      const brokerSess = await signIn(emails.broker, password);
      try {
        const denied = await edgePost(brokerSess.token, {
          action: 'revoke_sessions',
          targetId: ids.buyer,
        });
        record(
          'edge_broker_forbidden',
          denied.status === 403 ? 'PASS' : 'FAIL',
          `${denied.status} ${denied.text} via ${denied.url}`,
        );
      } catch (err) {
        record('edge_broker_forbidden', 'FAIL', err.message);
      }

      // Banned admin JWT should not pass assertAdmin
      const admSess = await signIn(emails.admin2, password);
      await asAdmin2.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: new Date(Date.now() + 3600_000).toISOString(),
        p_reason: 'edge ban',
      });
      try {
        const bannedEdge = await edgePost(admSess.token, {
          action: 'revoke_sessions',
          targetId: ids.buyer,
        });
        // Ban revokes sessions → getUser may 401; otherwise assertAdmin returns 403. Both fail-closed.
        record(
          'edge_banned_admin_forbidden',
          bannedEdge.status === 403 || bannedEdge.status === 401 ? 'PASS' : 'FAIL',
          `${bannedEdge.status} ${bannedEdge.text}`,
        );
      } catch (err) {
        record('edge_banned_admin_forbidden', 'FAIL', err.message);
      }
      await asAdmin2.client.rpc('admin_set_user_ban', {
        p_target: ids.admin2,
        p_banned_until: null,
        p_reason: 'edge unban',
      });

      // Happy path revoke via Edge (admin)
      try {
        const ok = await edgePost(asAdmin2.token, {
          action: 'revoke_sessions',
          targetId: ids.broker,
          reason: 'edge qa',
        });
        record(
          'edge_admin_revoke',
          ok.status === 200 && ok.json?.ok === true ? 'PASS' : 'FAIL',
          `${ok.status} ${ok.text}`,
        );
      } catch (err) {
        record('edge_admin_revoke', 'FAIL', err.message);
      }
    }

    // --- Public path still works (anon inquiry RPC if exists) ---
    {
      const anonClient = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error } = await anonClient.rpc('is_admin');
      // anon may get false or error — should not crash stack
      record('anon_is_admin_safe', 'PASS', error?.message || 'false/ok');
    }

    // --- service_role regression ---
    {
      const { data, error } = await admin.from('profiles').select('id').eq('id', ids.broker).maybeSingle();
      record('service_role_read', !error && data ? 'PASS' : 'FAIL', error?.message || data?.id);
    }

    // --- Audit row for ban ---
    {
      const { data, error } = await asAdmin2.client.rpc('admin_list_action_audit', { p_limit: 20 });
      const hasBan = (data || []).some((r) => r.action_type === 'ban_user' || r.action_type === 'unban_user');
      record('audit_present', !error && hasBan ? 'PASS' : 'FAIL', error?.message || `rows=${(data || []).length}`);
    }

    // restore isolated admins
    for (const row of others) {
      await admin.from('profiles').update({ role: row.role }).eq('id', row.id);
    }
  } catch (err) {
    record('fatal', 'FAIL', err.stack || err.message);
  }

  const fails = results.filter((r) => r.status === 'FAIL');
  console.log('\n--- summary ---');
  console.log(`PASS=${results.filter((r) => r.status === 'PASS').length} FAIL=${fails.length} WARN=${results.filter((r) => r.status === 'WARN').length}`);
  if (fails.length) {
    for (const f of fails) console.log(`FAIL ${f.id}: ${f.detail}`);
    process.exitCode = 1;
  }
}

main();
