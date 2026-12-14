import { expect, test, type Locator, type Page } from '@playwright/test';
import { evidencePath } from './evidence';
import { anonClient, createUser, loginViaUi, serviceClient, suffix } from './helpers';

type Broker = Awaited<ReturnType<typeof createUser>> & { slug: string; name: string };

async function publishedBroker(tag: string, label: string): Promise<Broker> {
  const user = await createUser('broker', `${label}-${tag}`);
  const slug = `${label}-${tag}`;
  const name = `מתווכת ${label} ${tag}`;
  const { error } = await serviceClient().from('broker_public_profiles').insert({
    user_id: user.id,
    slug,
    trade_name: name,
    headline: 'מתווכת QA',
    is_published: true,
    published_at: new Date().toISOString(),
  });
  expect(error).toBeNull();
  return { ...user, slug, name };
}

async function seedAgency(tag: string) {
  const owner = await createUser('broker', `agown-${tag}`);
  const agencySlug = `office-${tag}`;
  const { data: agency, error } = await serviceClient()
    .from('agency_public_profiles')
    .insert({
      owner_user_id: owner.id,
      slug: agencySlug,
      agency_name: `משרד ${tag}`,
      is_published: true,
      published_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  expect(error).toBeNull();
  expect(agency?.id).toBeTruthy();
  return { owner, agencyId: agency!.id as string, agencySlug };
}

async function memberRow(agencyId: string, brokerId: string) {
  const { data, error } = await serviceClient()
    .from('agency_public_broker_members')
    .select('status, role, consented_at, display_on_profile')
    .eq('agency_profile_id', agencyId)
    .eq('broker_user_id', brokerId)
    .maybeSingle();
  expect(error).toBeNull();
  return data;
}

async function publicRoster(agencyId: string) {
  const { data, error } = await anonClient()
    .from('public_agency_brokers')
    .select('broker_user_id')
    .eq('agency_profile_id', agencyId);
  expect(error).toBeNull();
  return (data ?? []).map((r) => r.broker_user_id as string);
}

async function inviteAndAccept(
  inviter: Broker['client'],
  agencyId: string,
  broker: Broker,
  role: 'admin' | 'agent',
  display = true,
) {
  const invite = await inviter.rpc('invite_agency_member', {
    p_agency_profile_id: agencyId,
    p_broker_slug: broker.slug,
    p_role: role,
  });
  expect(invite.error).toBeNull();
  const accept = await broker.client.rpc('respond_agency_invite', {
    p_agency_profile_id: agencyId,
    p_accept: true,
    p_display_on_profile: display,
  });
  expect(accept.error).toBeNull();
}

const SHOTS = evidencePath('audit', 'after', 'wave-b-plus');

async function shoot(page: Page, anchor: Locator | null, name: string) {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (anchor) await anchor.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: !anchor });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

test.describe('Wave B+ — agency membership with consent', () => {
  test('owner cannot forge consent by insert, update or accepting on the broker’s behalf', async () => {
    const tag = suffix();
    const { owner, agencyId } = await seedAgency(tag);
    const member = await publishedBroker(tag, 'agmem');

    const forgedInsert = await owner.client.from('agency_public_broker_members').insert({
      agency_profile_id: agencyId,
      broker_user_id: member.id,
      display_on_profile: true,
      consented_at: new Date().toISOString(),
      status: 'active',
    });
    expect(forgedInsert.error).not.toBeNull();
    expect(await memberRow(agencyId, member.id)).toBeNull();

    const invite = await owner.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: member.slug,
      p_role: 'agent',
    });
    expect(invite.error).toBeNull();
    expect(await memberRow(agencyId, member.id)).toMatchObject({ status: 'invited', consented_at: null });

    await owner.client
      .from('agency_public_broker_members')
      .update({ status: 'active', consented_at: new Date().toISOString(), display_on_profile: true })
      .eq('agency_profile_id', agencyId)
      .eq('broker_user_id', member.id);
    expect(await memberRow(agencyId, member.id)).toMatchObject({
      status: 'invited',
      consented_at: null,
      display_on_profile: false,
    });

    const ownerAccepts = await owner.client.rpc('respond_agency_invite', {
      p_agency_profile_id: agencyId,
      p_accept: true,
      p_display_on_profile: true,
    });
    expect(ownerAccepts.error?.message).toContain('invite_not_found');
    expect(await memberRow(agencyId, member.id)).toMatchObject({ status: 'invited' });
    expect(await publicRoster(agencyId)).toEqual([]);

    const pendingScope = await owner.client.rpc('my_agency_colleague_ids');
    expect(pendingScope.error).toBeNull();
    expect(pendingScope.data).not.toContain(member.id);
  });

  test('membership never exposes private CRM in either direction', async () => {
    const tag = suffix();
    const { owner, agencyId } = await seedAgency(tag);
    const member = await publishedBroker(tag, 'agcrm');
    await inviteAndAccept(owner.client, agencyId, member, 'admin');
    expect(await memberRow(agencyId, member.id)).toMatchObject({ status: 'active', role: 'admin' });

    const admin = serviceClient();
    for (const broker of [owner, member]) {
      const lead = await admin.from('leads').insert({ broker_id: broker.id, full_name: 'ליד פרטי', status: 'new' });
      const client = await admin.from('clients').insert({ broker_id: broker.id, full_name: 'לקוח פרטי' });
      expect(lead.error).toBeNull();
      expect(client.error).toBeNull();
    }

    for (const [viewer, other] of [
      [member, owner],
      [owner, member],
    ] as const) {
      for (const table of ['leads', 'clients'] as const) {
        const own = await viewer.client.from(table).select('id').eq('broker_id', viewer.id);
        expect(own.error).toBeNull();
        expect(own.data?.length).toBe(1);
        const leaked = await viewer.client.from(table).select('id').eq('broker_id', other.id);
        expect(leaked.error).toBeNull();
        expect(leaked.data).toEqual([]);
      }
    }
  });

  test('roles: admins manage agents only; agents and anon manage nothing', async () => {
    const tag = suffix();
    const { owner, agencyId } = await seedAgency(tag);
    const adminA = await publishedBroker(tag, 'adma');
    const adminB = await publishedBroker(tag, 'admb');
    const agent = await publishedBroker(tag, 'agt');
    const outsider = await publishedBroker(tag, 'out');
    await inviteAndAccept(owner.client, agencyId, adminA, 'admin');
    await inviteAndAccept(owner.client, agencyId, adminB, 'admin');
    await inviteAndAccept(adminA.client, agencyId, agent, 'agent');

    const adminInvitesAdmin = await adminA.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: outsider.slug,
      p_role: 'admin',
    });
    expect(adminInvitesAdmin.error?.message).toContain('not_allowed');

    const adminPromotesAgent = await adminA.client.rpc('set_agency_member_role', {
      p_agency_profile_id: agencyId,
      p_broker_user_id: agent.id,
      p_role: 'admin',
    });
    expect(adminPromotesAgent.error?.message).toContain('not_allowed');

    const adminRemovesAdmin = await adminA.client.rpc('remove_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_user_id: adminB.id,
    });
    expect(adminRemovesAdmin.error?.message).toContain('not_allowed');
    expect(await memberRow(agencyId, adminB.id)).toMatchObject({ status: 'active' });

    const agentLists = await agent.client.rpc('agency_members_for_manager', { p_agency_profile_id: agencyId });
    expect(agentLists.error?.message).toContain('not_allowed');
    const agentInvites = await agent.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: outsider.slug,
      p_role: 'agent',
    });
    expect(agentInvites.error?.message).toContain('not_allowed');
    const agentRows = await agent.client
      .from('agency_public_broker_members')
      .select('broker_user_id')
      .eq('agency_profile_id', agencyId);
    expect(agentRows.error).toBeNull();
    expect(agentRows.data).toEqual([{ broker_user_id: agent.id }]);

    const anonInvite = await anonClient().rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: outsider.slug,
      p_role: 'agent',
    });
    expect(anonInvite.error?.message).toMatch(/permission denied/i);
    const anonRows = await anonClient().from('agency_public_broker_members').select('broker_user_id');
    expect(anonRows.data ?? []).toEqual([]);

    const pending = await publishedBroker(tag, 'pen');
    const invitePending = await owner.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: pending.slug,
      p_role: 'agent',
    });
    expect(invitePending.error).toBeNull();
    const promotePending = await owner.client.rpc('set_agency_member_role', {
      p_agency_profile_id: agencyId,
      p_broker_user_id: pending.id,
      p_role: 'admin',
    });
    expect(promotePending.error?.message).toContain('membership_not_found');
    expect(await memberRow(agencyId, pending.id)).toMatchObject({ status: 'invited', role: 'agent' });

    const adminRemovesAgent = await adminA.client.rpc('remove_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_user_id: agent.id,
    });
    expect(adminRemovesAgent.error).toBeNull();
    expect(await memberRow(agencyId, agent.id)).toBeNull();
  });

  test('decline blocks re-invites for 30 days; opt-out and leaving remove the broker from the roster', async () => {
    const tag = suffix();
    const { owner, agencyId } = await seedAgency(tag);
    const decliner = await publishedBroker(tag, 'dec');
    const quiet = await publishedBroker(tag, 'qui');

    const invite = await owner.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: decliner.slug,
      p_role: 'agent',
    });
    expect(invite.error).toBeNull();
    const decline = await decliner.client.rpc('respond_agency_invite', {
      p_agency_profile_id: agencyId,
      p_accept: false,
      p_display_on_profile: false,
    });
    expect(decline.error).toBeNull();
    expect(await memberRow(agencyId, decliner.id)).toMatchObject({ status: 'declined', consented_at: null });
    const reinvite = await owner.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: decliner.slug,
      p_role: 'agent',
    });
    expect(reinvite.error?.message).toContain('recently_declined');
    const removeToBypass = await owner.client.rpc('remove_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_user_id: decliner.id,
    });
    expect(removeToBypass.error?.message).toContain('recently_declined');
    expect(await memberRow(agencyId, decliner.id)).toMatchObject({ status: 'declined' });

    await inviteAndAccept(owner.client, agencyId, quiet, 'agent', false);
    expect(await memberRow(agencyId, quiet.id)).toMatchObject({ status: 'active', display_on_profile: false });
    expect(await publicRoster(agencyId)).toEqual([]);
    const scope = await quiet.client.rpc('my_agency_colleague_ids');
    expect(scope.error).toBeNull();
    expect(scope.data).toEqual(expect.arrayContaining([owner.id, quiet.id]));

    const show = await quiet.client.rpc('set_my_agency_display', { p_agency_profile_id: agencyId, p_display: true });
    expect(show.error).toBeNull();
    expect(await publicRoster(agencyId)).toEqual([quiet.id]);

    const leave = await quiet.client.rpc('leave_agency', { p_agency_profile_id: agencyId });
    expect(leave.error).toBeNull();
    expect(await memberRow(agencyId, quiet.id)).toMatchObject({ status: 'left', consented_at: null });
    expect(await publicRoster(agencyId)).toEqual([]);
    const afterLeave = await owner.client.rpc('my_agency_colleague_ids');
    expect(afterLeave.error).toBeNull();
    expect(afterLeave.data).not.toContain(quiet.id);
  });

  test('owner invites in settings, broker opts in and accepts, team appears on the public office page', async ({
    page,
  }) => {
    const tag = suffix();
    const { owner, agencySlug } = await seedAgency(tag);
    const member = await publishedBroker(tag, 'agui');

    await loginViaUi(page, owner.email);
    await page.goto('/broker/settings?tab=public_profile');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).click();
    await page.getByLabel(/כתובת הפרופיל הציבורי של המתווך/).fill(`https://www.nexestate.co/agent/${member.slug}`);
    await page.getByRole('button', { name: 'הזמנה' }).click();
    await expect
      .poll(async () => {
        const { count } = await serviceClient()
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', member.id)
          .eq('type', 'info')
          .ilike('title', '%הזמנה להצטרף למשרד%');
        return count ?? 0;
      })
      .toBeGreaterThanOrEqual(1);
    const roster = page.getByRole('list', { name: 'חברי המשרד' });
    await expect(roster.getByText(member.name, { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(roster.getByText('ממתין לאישור')).toBeVisible();
    await shoot(page, roster, 'owner-team-invited');

    await page.goto(`/agency/${agencySlug}`);
    await expect(page.getByRole('heading', { name: `משרד ${tag}` })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'הצוות' })).toHaveCount(0);

    await loginViaUi(page, member.email, { resetSession: true });
    await page.goto('/broker/settings?tab=public_profile');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).click();
    const invites = page.getByRole('list', { name: 'הזמנות וחברות במשרדים' });
    await expect(invites.getByText(`משרד ${tag}`)).toBeVisible({ timeout: 10_000 });
    await expect(invites.getByText(/הוזמנת על ידי/)).toBeVisible();
    const optIn = invites.getByRole('checkbox', { name: 'הצגת הפרופיל שלי בעמוד המשרד' });
    await expect(optIn).not.toBeChecked();
    await optIn.check();
    await shoot(page, invites, 'member-invite-pending');
    await invites.getByRole('button', { name: 'אישור הצטרפות' }).click();
    await expect(invites.getByRole('button', { name: 'עזיבת המשרד' })).toBeVisible({ timeout: 10_000 });

    await page.goto(`/agency/${agencySlug}`);
    await expect(page.getByRole('heading', { name: 'הצוות' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: new RegExp(member.name) })).toHaveAttribute(
      'href',
      `/agent/${member.slug}`,
    );
    await shoot(page, null, 'public-office-team');
  });
});
