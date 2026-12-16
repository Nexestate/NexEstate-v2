/**
 * Local-only communication systems acceptance audit (synthetic data).
 * Finite, non-interactive. No production writes.
 */
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const LOCAL_SERVICE =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const PASSWORD = 'LocalTest!2026Aa';
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const findings = [];
const pass = (id, detail) => findings.push({ id, ok: true, detail });
const fail = (id, detail) => findings.push({ id, ok: false, detail });

function tag() {
  return randomBytes(3).toString('hex');
}
function anon() {
  return createClient(LOCAL_URL, LOCAL_ANON, opts);
}
function service() {
  return createClient(LOCAL_URL, LOCAL_SERVICE, opts);
}
function promote(userId) {
  execSync(
    `docker exec supabase_db_nexestate-v2 psql -U postgres -c "set session_replication_role=replica; update public.profiles set role='admin' where id='${userId}';"`,
    { stdio: 'pipe' },
  );
}
async function createUser(role, label) {
  const email = `${role}-${label}@test.local`;
  const a = anon();
  const signup = await a.auth.signUp({
    email,
    password: PASSWORD,
    options: { data: { full_name: label, role } },
  });
  if (signup.error && !signup.error.message.includes('already registered')) throw signup.error;
  const client = anon();
  const si = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (si.error) throw si.error;
  const id = si.data.user.id;
  await service().from('profiles').upsert({ id, email, full_name: label, role });
  return { email, id, client };
}

async function auditPublicInquiries() {
  const t = tag();
  const email = `inq-${t}@test.local`;
  const source = `/contact?type=demo&audit=${t}`;

  const { data: id1, error: e1 } = await anon().rpc('submit_public_site_inquiry', {
    p_inquiry_type: 'demo',
    p_full_name: 'בודק פניות',
    p_email: email,
    p_phone: '0501234567',
    p_subject: `הדגמה ${t}`,
    p_message: 'בדיקת קבלה מקומית',
    p_source_path: source,
    p_website_trap: '',
  });
  if (e1) fail('inq.submit', e1.message);
  else pass('inq.submit', `id=${id1}`);

  const direct = await anon().from('public_site_inquiries').insert({
    inquiry_type: 'general',
    full_name: 'bypass',
    email: `bypass-${t}@test.local`,
    subject: 'bypass',
    source_path: '/',
  });
  if (direct.error) pass('inq.direct_insert_denied', direct.error.message);
  else fail('inq.direct_insert_denied', 'anon INSERT succeeded');

  const admin = await createUser('broker', `adm-inq-${t}`);
  promote(admin.id);
  await admin.client.auth.signInWithPassword({ email: admin.email, password: PASSWORD });

  const statusOk = await admin.client.rpc('admin_update_public_site_inquiry_status', {
    p_id: id1,
    p_status: 'reviewed',
  });
  if (statusOk.error) fail('inq.status_rpc', statusOk.error.message);
  else pass('inq.status_rpc', 'reviewed');

  const broker = await createUser('broker', `brk-inq-${t}`);
  const denied = await broker.client.rpc('admin_update_public_site_inquiry_status', {
    p_id: id1,
    p_status: 'closed',
  });
  if (denied.error) pass('inq.status_broker_denied', denied.error.message);
  else fail('inq.status_broker_denied', 'broker updated status');
}

async function auditSupport() {
  const t = tag();
  const owner = await createUser('broker', `own-sup-${t}`);
  const other = await createUser('broker', `oth-sup-${t}`);
  const admin = await createUser('broker', `adm-sup-${t}`);
  promote(admin.id);
  await admin.client.auth.signInWithPassword({ email: admin.email, password: PASSWORD });

  const { data: ticket, error: insErr } = await owner.client
    .from('support_tickets')
    .insert({ user_id: owner.id, subject: `נושא ${t}`, message: 'הודעה ראשונה' })
    .select('*')
    .single();
  if (insErr) fail('sup.create', insErr.message);
  else pass('sup.create', ticket.id);

  const selfClose = await owner.client
    .from('support_tickets')
    .update({ status: 'resolved', admin_notes: 'user-wrote-notes' })
    .eq('id', ticket.id)
    .select('status, admin_notes')
    .maybeSingle();
  if (selfClose.data?.status === 'resolved' || selfClose.data?.admin_notes === 'user-wrote-notes') {
    fail('sup.user_update_privileged_fields', JSON.stringify(selfClose.data));
  } else {
    pass('sup.user_update_privileged_fields', selfClose.error?.message ?? 'blocked');
  }

  const lifeClose = await owner.client.rpc('set_my_support_ticket_status', {
    p_ticket_id: ticket.id,
    p_status: 'resolved',
  });
  if (lifeClose.error) fail('sup.owner_close_rpc', lifeClose.error.message);
  else pass('sup.owner_close_rpc', 'resolved');

  const lifeOpen = await owner.client.rpc('set_my_support_ticket_status', {
    p_ticket_id: ticket.id,
    p_status: 'open',
  });
  if (lifeOpen.error) fail('sup.owner_reopen_rpc', lifeOpen.error.message);
  else pass('sup.owner_reopen_rpc', 'open');

  const crossLife = await other.client.rpc('set_my_support_ticket_status', {
    p_ticket_id: ticket.id,
    p_status: 'resolved',
  });
  if (crossLife.error) pass('sup.cross_lifecycle_denied', crossLife.error.message);
  else fail('sup.cross_lifecycle_denied', 'other closed ticket');

  const directMsg = await owner.client.from('support_ticket_messages').insert({
    ticket_id: ticket.id,
    author_id: owner.id,
    body: 'direct-insert-bypass',
    is_staff: false,
  });
  if (directMsg.error) pass('sup.direct_insert_denied', directMsg.error.message);
  else fail('sup.direct_insert_denied', 'INSERT succeeded');

  const adminDirect = await admin.client.from('support_ticket_messages').insert({
    ticket_id: ticket.id,
    author_id: admin.id,
    body: 'admin-direct',
    is_staff: true,
  });
  if (adminDirect.error) pass('sup.admin_direct_insert_denied', adminDirect.error.message);
  else fail('sup.admin_direct_insert_denied', 'admin INSERT succeeded');

  const staff = await admin.client.rpc('append_support_ticket_message', {
    p_ticket_id: ticket.id,
    p_body: 'תשובת צוות לביקורת',
    p_as_staff: true,
  });
  if (staff.error) fail('sup.admin_reply', staff.error.message);
  else pass('sup.admin_reply', staff.data);

  const { data: notifs } = await owner.client
    .from('notifications')
    .select('title, link')
    .eq('user_id', owner.id)
    .order('created_at', { ascending: false })
    .limit(5);
  const n = (notifs ?? []).find((x) => String(x.title).includes('תשובה'));
  if (n && String(n.link).includes('tab=support')) pass('sup.notification_deeplink', n.link);
  else if (n) fail('sup.notification_deeplink', `link=${n.link}`);
  else fail('sup.notification_deeplink', 'missing');

  const { data: otherNotifs } = await other.client.from('notifications').select('id').eq('user_id', owner.id);
  if (!otherNotifs?.length) pass('sup.notif_isolation', 'empty');
  else fail('sup.notif_isolation', `leaked ${otherNotifs.length}`);
}

async function main() {
  console.log('=== Communication hardening local audit ===');
  console.log(`API: ${LOCAL_URL}`);
  await auditPublicInquiries();
  await auditSupport();
  const failed = findings.filter((f) => !f.ok);
  for (const f of findings) console.log(`${f.ok ? 'PASS' : 'FAIL'}  ${f.id}  —  ${f.detail}`);
  console.log(`\nPassed: ${findings.filter((f) => f.ok).length}  Failed: ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
