import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, promoteLocalAdmin, suffix } from './helpers';

test.describe('support ticket messaging', () => {
  test('RLC: user thread, staff reply, notification, cross-user denied', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `sup-${tag}`);
    const other = await createUser('broker', `oth-${tag}`);
    const admin = await createUser('broker', `adm-${tag}`);
    promoteLocalAdmin(admin.id);

    const { data: ticketId, error: insErr } = await broker.client
      .from('support_tickets')
      .insert({ user_id: broker.id, subject: `נושא ${tag}`, message: 'הודעה ראשונה' })
      .select('id')
      .single();
    expect(insErr).toBeNull();

    const msgUser = await broker.client.rpc('append_support_ticket_message', {
      p_ticket_id: ticketId!.id,
      p_body: 'המשך מהלקוח',
      p_as_staff: false,
    });
    expect(msgUser.error).toBeNull();

    const denied = await other.client.rpc('append_support_ticket_message', {
      p_ticket_id: ticketId!.id,
      p_body: 'פריצה',
      p_as_staff: false,
    });
    expect(denied.error).not.toBeNull();

    const staff = await admin.client.rpc('append_support_ticket_message', {
      p_ticket_id: ticketId!.id,
      p_body: 'תשובת צוות',
      p_as_staff: true,
    });
    expect(staff.error).toBeNull();

    const { data: msgs } = await broker.client
      .from('support_ticket_messages')
      .select('body, is_staff')
      .eq('ticket_id', ticketId!.id)
      .order('created_at');
    expect(msgs?.some((m) => m.is_staff && m.body.includes('תשובת צוות'))).toBe(true);

    const { data: notifs } = await broker.client.from('notifications').select('title, is_read').eq('user_id', broker.id);
    expect(notifs?.some((n) => n.title.includes('תשובה'))).toBe(true);

    await loginViaUi(page, broker.email);
    await page.goto('/broker/settings?tab=privacy');
    await expect(page.getByText('הפניות שלי')).toBeVisible({ timeout: 25_000 });
  });
});