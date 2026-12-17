/**
 * Sprint E local QA — isolated to local Supabase (port 54422 / API 54421).
 * Never targets production. Never mutates real owner/QA production users.
 */
import { createClient } from '@supabase/supabase-js';
import { createHash, randomUUID } from 'node:crypto';

const API = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM0MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzQxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const results = [];
function record(id, status, detail = '') {
  results.push({ id, status, detail });
  const mark = status === 'PASS' ? '✓' : status === 'FAIL' ? '✗' : '•';
  console.log(`${mark} ${id}${detail ? ` — ${detail}` : ''}`);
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
  const id = data.user.id;
  await admin.from('profiles').upsert({
    id,
    email,
    full_name: email.split('@')[0],
    role,
  });
  return id;
}

async function signIn(email, password) {
  const client = createClient(API, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return createClient(API, ANON, {
    global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function main() {
  if (!API.includes('127.0.0.1') && !API.includes('localhost')) {
    throw new Error('Refusing to run Sprint E QA against non-local API');
  }

  const admin = createClient(API, SERVICE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tag = randomUUID().slice(0, 8);
  const password = `SprintE-${tag}!aA1`;
  const emails = {
    adminA: `sprint-e.admin-a.${tag}@nexestate.local`,
    adminB: `sprint-e.admin-b.${tag}@nexestate.local`,
    broker: `sprint-e.broker.${tag}@nexestate.local`,
    buyer: `sprint-e.buyer.${tag}@nexestate.local`,
  };

  let adminAId;
  let adminBId;
  let brokerId;
  let buyerId;

  try {
    adminAId = await createUser(admin, emails.adminA, password, 'admin');
    adminBId = await createUser(admin, emails.adminB, password, 'admin');
    brokerId = await createUser(admin, emails.broker, password, 'broker');
    buyerId = await createUser(admin, emails.buyer, password, 'buyer');
    record('seed_users', 'PASS', tag);

    // Ensure migration functions exist
    const probe = await admin.rpc('admin_count_available_admins');
    assert(!probe.error, probe.error?.message || 'count missing');
    record('migration_rpcs_present', 'PASS', `available_admins=${probe.data}`);

    const asAdminA = await signIn(emails.adminA, password);
    const asBroker = await signIn(emails.broker, password);
    const asBuyer = await signIn(emails.buyer, password);

    // Admin changes broker → buyer
    {
      const { data, error } = await asAdminA.rpc('admin_assign_user_role', {
        p_target: brokerId,
        p_role: 'buyer',
        p_reason: 'qa demote broker',
        p_acknowledge_impact: true,
        p_action_id: `qa-demote-${tag}`,
      });
      assert(!error, error?.message || 'assign failed');
      assert(data?.ok === true, 'expected ok');
      const { data: row } = await admin.from('profiles').select('role').eq('id', brokerId).single();
      assert(row.role === 'buyer', `role=${row.role}`);
      record('admin_demotes_broker', 'PASS');
    }

    // Restore broker for later
    await asAdminA.rpc('admin_assign_user_role', {
      p_target: brokerId,
      p_role: 'broker',
      p_reason: 'qa restore',
      p_acknowledge_impact: true,
    });

    // Non-admin cannot assign
    {
      const { error } = await asBroker.rpc('admin_assign_user_role', {
        p_target: buyerId,
        p_role: 'admin',
        p_reason: 'should fail',
      });
      assert(error, 'expected forbidden');
      record('broker_cannot_assign', 'PASS', error.message);
    }

    // Self escalate blocked by trigger + RPC self check
    {
      const { error } = await asBuyer.rpc('admin_assign_user_role', {
        p_target: buyerId,
        p_role: 'admin',
      });
      assert(error, 'expected self/forbidden failure');
      const { data: row } = await admin.from('profiles').select('role').eq('id', buyerId).single();
      assert(row.role === 'buyer', 'buyer escalated');
      record('self_escalate_blocked', 'PASS');
    }

    // Admin cannot change own role via RPC
    {
      const { error } = await asAdminA.rpc('admin_assign_user_role', {
        p_target: adminAId,
        p_role: 'buyer',
        p_reason: 'self',
      });
      assert(error && /self_change_forbidden|P0001/i.test(error.message), error?.message);
      record('admin_self_demote_blocked', 'PASS');
    }

    // Ban temporary
    {
      const until = new Date(Date.now() + 3600_000).toISOString();
      const { data, error } = await asAdminA.rpc('admin_set_user_ban', {
        p_target: brokerId,
        p_banned_until: until,
        p_reason: 'temp ban qa',
      });
      assert(!error, error?.message);
      assert(data?.ok === true, 'ban ok');
      const { data: banned } = await admin.rpc('admin_is_user_banned', { p_user_id: brokerId });
      // service role may call via SQL; use auth admin getUser
      const { data: u } = await admin.auth.admin.getUserById(brokerId);
      assert(u.user.banned_until, 'banned_until missing');
      record('temp_ban', 'PASS', u.user.banned_until);
    }

    // Banned user login should fail
    {
      const client = createClient(API, ANON, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error } = await client.auth.signInWithPassword({
        email: emails.broker,
        password,
      });
      assert(error, 'banned login should fail');
      record('banned_login_blocked', 'PASS', error.message);
    }

    // Unban
    {
      const { error } = await asAdminA.rpc('admin_set_user_ban', {
        p_target: brokerId,
        p_banned_until: null,
        p_reason: 'unban qa',
      });
      assert(!error, error?.message);
      record('unban', 'PASS');
    }

    // Indefinite ban
    {
      const { error } = await asAdminA.rpc('admin_set_user_ban', {
        p_target: buyerId,
        p_banned_until: '9999-12-31T23:59:59.999Z',
        p_reason: 'indefinite qa',
      });
      assert(!error, error?.message);
      const { data: u } = await admin.auth.admin.getUserById(buyerId);
      assert(u.user.banned_until, 'indefinite ban missing');
      await asAdminA.rpc('admin_set_user_ban', {
        p_target: buyerId,
        p_banned_until: null,
        p_reason: 'cleanup',
      });
      record('indefinite_ban', 'PASS');
    }

    // Isolate last-admin tests from polluted local admin roster.
    const { data: priorAdmins } = await admin
      .from('profiles')
      .select('id, role')
      .in('role', ['admin', 'superadmin']);
    const otherAdmins = (priorAdmins || []).filter(
      (r) => r.id !== adminAId && r.id !== adminBId,
    );
    const otherAdminIds = otherAdmins.map((r) => r.id);
    if (otherAdminIds.length) {
      await admin.from('profiles').update({ role: 'buyer' }).in('id', otherAdminIds);
    }
    await admin.from('profiles').update({ role: 'admin' }).in('id', [adminAId, adminBId]);
    await admin.auth.admin.updateUserById(adminAId, { ban_duration: 'none' });
    await admin.auth.admin.updateUserById(adminBId, { ban_duration: 'none' });

    // Last admin: demote B, A cannot demote/ban self; B (buyer) cannot demote A
    {
      const freshA = await signIn(emails.adminA, password);
      await freshA.rpc('admin_assign_user_role', {
        p_target: adminBId,
        p_role: 'buyer',
        p_reason: 'make A last admin',
        p_acknowledge_impact: true,
      });
      const self = await freshA.rpc('admin_assign_user_role', {
        p_target: adminAId,
        p_role: 'buyer',
      });
      assert(self.error, 'last admin self demote');
      const banSelf = await freshA.rpc('admin_set_user_ban', {
        p_target: adminAId,
        p_banned_until: new Date(Date.now() + 86400000).toISOString(),
        p_reason: 'self ban',
      });
      assert(banSelf.error, 'last admin self ban');
      // Direct UPDATE self role should no-op via trigger
      await freshA.from('profiles').update({ role: 'buyer' }).eq('id', adminAId);
      const { data: row } = await admin.from('profiles').select('role').eq('id', adminAId).single();
      assert(row.role === 'admin', `direct self update -> ${row.role}`);
      record('last_admin_protected', 'PASS');
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminBId);
    }

    // Concurrent last-admin race: both try to demote each other
    {
      await admin.from('profiles').update({ role: 'admin' }).in('id', [adminAId, adminBId]);
      const asAdminA2 = await signIn(emails.adminA, password);
      const asAdminB = await signIn(emails.adminB, password);
      const [r1, r2] = await Promise.all([
        asAdminA2.rpc('admin_assign_user_role', {
          p_target: adminBId,
          p_role: 'buyer',
          p_reason: 'race A→B',
          p_acknowledge_impact: true,
          p_action_id: `race-a-${tag}`,
        }),
        asAdminB.rpc('admin_assign_user_role', {
          p_target: adminAId,
          p_role: 'buyer',
          p_reason: 'race B→A',
          p_acknowledge_impact: true,
          p_action_id: `race-b-${tag}`,
        }),
      ]);
      const successCount = [r1, r2].filter((r) => !r.error && r.data?.ok).length;
      const failCount = [r1, r2].filter((r) => r.error).length;
      const { data: admins } = await admin
        .from('profiles')
        .select('id, role')
        .in('id', [adminAId, adminBId]);
      const stillAdmin = admins.filter((a) => a.role === 'admin' || a.role === 'superadmin').length;
      assert(stillAdmin >= 1, `admins left=${stillAdmin}`);
      assert(successCount === 1 && failCount === 1, `success=${successCount} fail=${failCount}`);
      record('concurrency_last_admin', 'PASS', `stillAdmin=${stillAdmin}`);
    }

    // Restore other admins demoted for isolation (preserve prior role).
    for (const row of otherAdmins) {
      await admin.from('profiles').update({ role: row.role }).eq('id', row.id);
    }

    // Banned admin loses is_admin even with JWT
    {
      // Ensure A is admin
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminAId);
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminBId);
      const asAdminB = await signIn(emails.adminB, password);
      const until = new Date(Date.now() + 86400000).toISOString();
      await asAdminB.rpc('admin_set_user_ban', {
        p_target: adminAId,
        p_banned_until: until,
        p_reason: 'jwt ban test',
      });
      // Old asAdminA session
      const { data: stillAdmin, error } = await asAdminA.rpc('is_admin');
      assert(!error, error?.message);
      assert(stillAdmin === false, `is_admin=${stillAdmin}`);
      // Cannot assign while banned
      const { error: assignErr } = await asAdminA.rpc('admin_assign_user_role', {
        p_target: brokerId,
        p_role: 'buyer',
      });
      assert(assignErr, 'banned admin assign should fail');
      await asAdminB.rpc('admin_set_user_ban', {
        p_target: adminAId,
        p_banned_until: null,
        p_reason: 'cleanup jwt',
      });
      record('banned_admin_jwt_denied', 'PASS');
    }

    // Demoted user with old JWT loses admin
    {
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminAId);
      const asAdminFresh = await signIn(emails.adminA, password);
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminBId);
      const asAdminB = await signIn(emails.adminB, password);
      await asAdminB.rpc('admin_assign_user_role', {
        p_target: adminAId,
        p_role: 'buyer',
        p_reason: 'jwt demote',
        p_acknowledge_impact: true,
      });
      const { data: isAdm } = await asAdminFresh.rpc('is_admin');
      assert(isAdm === false, 'demoted jwt still admin');
      record('demoted_jwt_denied', 'PASS');
    }

    // Audit rows exist
    {
      const asAdminB = await signIn(emails.adminB, password);
      // ensure B admin
      await admin.from('profiles').update({ role: 'admin' }).eq('id', adminBId);
      const signedB = await signIn(emails.adminB, password);
      const { data, error } = await signedB.rpc('admin_list_action_audit', { p_limit: 50 });
      assert(!error, error?.message);
      assert(Array.isArray(data) && data.length > 0, 'audit empty');
      const hasReject = data.some((r) => r.result === 'rejected' || r.result === 'success');
      assert(hasReject, 'audit missing results');
      record('audit_present', 'PASS', `rows=${data.length}`);
      void asAdminB;
    }

    // Direct unauthorized REST role update attempt as buyer
    {
      const { error } = await asBuyer.from('profiles').update({ role: 'admin' }).eq('id', buyerId);
      // May be silent no-op via trigger or RLS error
      const { data: row } = await admin.from('profiles').select('role').eq('id', buyerId).single();
      assert(row.role === 'buyer', `buyer role became ${row.role}`);
      record('direct_update_blocked', 'PASS', error?.message || 'noop/trigger');
    }

    // Leases untouched locally — just ensure count query works
    {
      const { count, error } = await admin
        .from('leases')
        .select('id', { count: 'exact', head: true });
      assert(!error, error?.message);
      record('leases_readable', 'PASS', `count=${count}`);
    }

    record('summary_hash', 'INFO', createHash('sha256').update(JSON.stringify(results)).digest('hex').slice(0, 12));
  } catch (err) {
    record('fatal', 'FAIL', err instanceof Error ? err.message : String(err));
  } finally {
    // Cleanup test users (local only)
    for (const id of [adminAId, adminBId, brokerId, buyerId]) {
      if (!id) continue;
      try {
        await admin.auth.admin.deleteUser(id);
      } catch {
        /* ignore */
      }
    }
    record('cleanup', 'PASS');
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log('\n' + JSON.stringify({ failed: failed.length, results }, null, 2));
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
