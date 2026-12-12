import { expect, test, type Locator, type Page } from '@playwright/test';
import { anonClient, createUser, loginViaUi, serviceClient, suffix } from './helpers';

async function seedAgency(tag: string) {
  const admin = serviceClient();
  const owner = await createUser('broker', `agown-${tag}`);
  const member = await createUser('broker', `agmem-${tag}`);
  const memberSlug = `agmem-${tag}`;
  const brokerProfile = await admin.from('broker_public_profiles').insert({
    user_id: member.id,
    slug: memberSlug,
    trade_name: `מתווכת ${tag}`,
    headline: 'מתווכת QA',
    is_published: true,
    published_at: new Date().toISOString(),
  });
  expect(brokerProfile.error).toBeNull();
  const agencySlug = `office-${tag}`;
  const { data: agency, error } = await admin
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
  return { owner, member, memberSlug, agencyId: agency!.id as string, agencySlug };
}

const SHOTS = 'docs/screenshots/audit/after/wave-b-plus';

async function shoot(page: Page, anchor: Locator | null, name: string) {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (anchor) await anchor.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: !anchor });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function publicRoster(agencyId: string) {
  const { data } = await anonClient()
    .from('public_agency_brokers')
    .select('broker_user_id')
    .eq('agency_profile_id', agencyId);
  return (data ?? []).map((r) => r.broker_user_id as string);
}

test.describe('Wave B+ — agency membership with consent', () => {
  test('owner cannot fake consent; roster and office scope follow the broker’s decision', async () => {
    const { owner, member, memberSlug, agencyId } = await seedAgency(suffix());

    const forged = await owner.client.from('agency_public_broker_members').insert({
      agency_profile_id: agencyId,
      broker_user_id: member.id,
      display_on_profile: true,
      consented_at: new Date().toISOString(),
      status: 'active',
    });
    expect(forged.error).not.toBeNull();
    const { data: forgedRows } = await serviceClient()
      .from('agency_public_broker_members')
      .select('broker_user_id')
      .eq('agency_profile_id', agencyId);
    expect(forgedRows ?? []).toEqual([]);
    expect(await publicRoster(agencyId)).toEqual([]);

    const strangerInvite = await member.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: memberSlug,
      p_role: 'agent',
    });
    expect(strangerInvite.error?.message).toContain('not_allowed');

    const invite = await owner.client.rpc('invite_agency_member', {
      p_agency_profile_id: agencyId,
      p_broker_slug: memberSlug,
      p_role: 'agent',
    });
    expect(invite.error).toBeNull();
    expect(await publicRoster(agencyId)).toEqual([]);
    const pendingScope = await owner.client.rpc('my_agency_colleague_ids');
    expect(pendingScope.data).not.toContain(member.id);

    const accept = await member.client.rpc('respond_agency_invite', {
      p_agency_profile_id: agencyId,
      p_accept: true,
      p_display_on_profile: true,
    });
    expect(accept.error).toBeNull();
    expect(await publicRoster(agencyId)).toEqual([member.id]);
    const memberScope = await member.client.rpc('my_agency_colleague_ids');
    expect(memberScope.data).toEqual(expect.arrayContaining([owner.id, member.id]));

    const admin = serviceClient();
    const seededLead = await admin
      .from('leads')
      .insert({ broker_id: owner.id, full_name: 'ליד פרטי של הבעלים', status: 'new' });
    const seededClient = await admin
      .from('clients')
      .insert({ broker_id: owner.id, full_name: 'לקוח פרטי של הבעלים' });
    expect(seededLead.error).toBeNull();
    expect(seededClient.error).toBeNull();
    const ownLeads = await owner.client.from('leads').select('id').eq('broker_id', owner.id);
    expect(ownLeads.data?.length).toBe(1);
    const leakedLeads = await member.client.from('leads').select('id').eq('broker_id', owner.id);
    const leakedClients = await member.client.from('clients').select('id').eq('broker_id', owner.id);
    expect(leakedLeads.data ?? []).toEqual([]);
    expect(leakedClients.data ?? []).toEqual([]);

    const leave = await member.client.rpc('leave_agency', { p_agency_profile_id: agencyId });
    expect(leave.error).toBeNull();
    expect(await publicRoster(agencyId)).toEqual([]);
    const afterLeave = await owner.client.rpc('my_agency_colleague_ids');
    expect(afterLeave.data).not.toContain(member.id);
  });

  test('owner invites in settings, broker accepts, team appears on the public office page', async ({ page }) => {
    const tag = suffix();
    const { owner, member, memberSlug, agencySlug } = await seedAgency(tag);

    await loginViaUi(page, owner.email);
    await page.goto('/broker/settings?tab=public_profile');
    await page.getByRole('button', { name: 'פרופיל שיווקי' }).click();
    await page.getByLabel(/כתובת הפרופיל הציבורי של המתווך/).fill(memberSlug);
    await page.getByRole('button', { name: 'הזמנה' }).click();
    const roster = page.getByRole('list', { name: 'חברי המשרד' });
    await expect(roster.getByText(`מתווכת ${tag}`)).toBeVisible({ timeout: 10_000 });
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
    await shoot(page, invites, 'member-invite-pending');
    await invites.getByRole('button', { name: 'אישור הצטרפות' }).click();
    await expect(invites.getByRole('button', { name: 'עזיבת המשרד' })).toBeVisible({ timeout: 10_000 });

    await page.goto(`/agency/${agencySlug}`);
    await expect(page.getByRole('heading', { name: 'הצוות' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: new RegExp(`מתווכת ${tag}`) })).toHaveAttribute(
      'href',
      `/agent/${memberSlug}`,
    );
    await shoot(page, null, 'public-office-team');
  });
});
