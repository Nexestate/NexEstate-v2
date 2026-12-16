import { expect, test } from '@playwright/test';
import { anonClient, createUser, promoteLocalAdmin, serviceClient, suffix } from './helpers';

test.describe('comms support hardening regressions', () => {
  test('blocks privileged UPDATE, direct message INSERT; allows owner lifecycle + admin inquiry status', async () => {
    const tag = suffix();
    const owner = await createUser('broker', `hard-own-${tag}`);
    const other = await createUser('broker', `hard-oth-${tag}`);
    const admin = await createUser('broker', `hard-adm-${tag}`);
    promoteLocalAdmin(admin.id);
    await admin.client.auth.signInWithPassword({ email: admin.email, password: 'LocalTest!2026Aa' });

    const { data: ticket, error: insErr } = await owner.client
      .from('support_tickets')
      .insert({ user_id: owner.id, subject: `harden ${tag}`, message: 'ראשונה' })
      .select('id, status, admin_notes')
      .single();
    expect(insErr).toBeNull();

    // Regression: owner must not set admin_notes / arbitrary status via table UPDATE
    const priv = await owner.client
      .from('support_tickets')
      .update({ status: 'resolved', admin_notes: 'hack' })
      .eq('id', ticket!.id)
      .select('status, admin_notes')
      .maybeSingle();
    expect(priv.data?.admin_notes === 'hack' || priv.data?.status === 'resolved').toBeFalsy();

    // Authorized owner close/reopen
    const close = await owner.client.rpc('set_my_support_ticket_status', {
      p_ticket_id: ticket!.id,
      p_status: 'resolved',
    });
    expect(close.error).toBeNull();
    const reopen = await owner.client.rpc('set_my_support_ticket_status', {
      p_ticket_id: ticket!.id,
      p_status: 'open',
    });
    expect(reopen.error).toBeNull();

    const crossLife = await other.client.rpc('set_my_support_ticket_status', {
      p_ticket_id: ticket!.id,
      p_status: 'resolved',
    });
    expect(crossLife.error).not.toBeNull();

    // Regression: direct INSERT bypass denied
    const direct = await owner.client.from('support_ticket_messages').insert({
      ticket_id: ticket!.id,
      author_id: owner.id,
      body: 'bypass',
      is_staff: false,
    });
    expect(direct.error).not.toBeNull();

    const staffSpoof = await owner.client.from('support_ticket_messages').insert({
      ticket_id: ticket!.id,
      author_id: owner.id,
      body: 'staff',
      is_staff: true,
    });
    expect(staffSpoof.error).not.toBeNull();

    // Admin direct INSERT also denied (must use RPC for notifications)
    const adminDirect = await admin.client.from('support_ticket_messages').insert({
      ticket_id: ticket!.id,
      author_id: admin.id,
      body: 'admin-direct',
      is_staff: true,
    });
    expect(adminDirect.error).not.toBeNull();

    const staffRpc = await admin.client.rpc('append_support_ticket_message', {
      p_ticket_id: ticket!.id,
      p_body: 'תשובת צוות hardening',
      p_as_staff: true,
    });
    expect(staffRpc.error).toBeNull();

    const { data: notifs } = await owner.client
      .from('notifications')
      .select('link, title')
      .eq('user_id', owner.id)
      .order('created_at', { ascending: false })
      .limit(3);
    expect(notifs?.some((n) => String(n.link).includes('tab=support'))).toBe(true);

    // Anon cannot touch tickets / messages
    const anonIns = await anonClient().from('support_tickets').insert({
      user_id: owner.id,
      subject: 'anon',
      message: 'anon',
    });
    expect(anonIns.error).not.toBeNull();

    // Public inquiry status RPC — admin only
    const { data: inqId } = await anonClient().rpc('submit_public_site_inquiry', {
      p_inquiry_type: 'general',
      p_full_name: 'Hardening',
      p_email: `hard-inq-${tag}@test.local`,
      p_subject: `inq ${tag}`,
      p_source_path: `/audit/${tag}`,
      p_website_trap: '',
    });
    expect(inqId).toBeTruthy();

    const brokerStatus = await owner.client.rpc('admin_update_public_site_inquiry_status', {
      p_id: inqId,
      p_status: 'reviewed',
    });
    expect(brokerStatus.error).not.toBeNull();

    const adminStatus = await admin.client.rpc('admin_update_public_site_inquiry_status', {
      p_id: inqId,
      p_status: 'reviewed',
    });
    expect(adminStatus.error).toBeNull();

    // Existing ticket row preserved (id still readable)
    const { data: still } = await serviceClient().from('support_tickets').select('id, subject').eq('id', ticket!.id).single();
    expect(still?.subject).toContain(tag);
  });
});
