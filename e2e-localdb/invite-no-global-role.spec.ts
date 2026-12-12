import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, promoteLocalAdmin, serviceClient, suffix } from './helpers';

type User = Awaited<ReturnType<typeof createUser>>;

/** Product decision: a property invitation grants access to that property only — never a global role. */
test.describe.serial('property invitations never change the global role (Supabase Local)', () => {
  const admin = serviceClient();
  const tag = suffix();
  let owner: User;
  let platformAdmin: User;
  let propertyId = '';

  async function roleOf(id: string) {
    const { data } = await admin.from('profiles').select('role').eq('id', id).single();
    return data!.role as string;
  }

  async function shareOf(userId: string) {
    const { data } = await admin.from('property_shares').select('permission_level').eq('property_id', propertyId).eq('shared_with', userId);
    return data ?? [];
  }

  test.beforeAll(async () => {
    owner = await createUser('broker', `inr-own-${tag}`);
    platformAdmin = await createUser('broker', `inr-adm-${tag}`);
    promoteLocalAdmin(platformAdmin.id);
    const { data, error } = await admin
      .from('properties')
      .insert({ title: `נכס הזמנה ${tag}`, address: 'רחוב ההזמנה 1', city: 'חיפה', broker_id: owner.id, owner_id: owner.id, created_by: owner.id, price: 1, visibility: 'private', kind: 'apartment' })
      .select('id')
      .single();
    expect(error).toBeNull();
    propertyId = data!.id;
    expect(await roleOf(platformAdmin.id)).toBe('admin');
  });

  test('a new user who signs up from a legacy "owner" invite gets property access and stays a buyer', async () => {
    const email = `buyer-inr-new-${tag}@test.local`;
    const { data: invite, error } = await owner.client
      .from('pending_invites')
      .insert({ property_id: propertyId, invited_by: owner.id, email, permission_level: 'edit', status: 'pending', intended_role: 'owner' })
      .select('id')
      .single();
    expect(error).toBeNull();

    const invitee = await createUser('buyer', `inr-new-${tag}`);
    expect(await shareOf(invitee.id)).toEqual([{ permission_level: 'edit' }]);
    expect(await roleOf(invitee.id)).toBe('buyer');
    const { data: claimed } = await admin.from('pending_invites').select('status').eq('id', invite!.id).single();
    expect(claimed!.status).toBe('claimed');

    const { data: property } = await admin.from('properties').select('owner_id, broker_id').eq('id', propertyId).single();
    expect(property).toEqual({ owner_id: owner.id, broker_id: owner.id });
  });

  test('an existing user who claims a "partner" invite on login stays a buyer', async () => {
    const existing = await createUser('buyer', `inr-old-${tag}`);
    const { error } = await owner.client
      .from('pending_invites')
      .insert({ property_id: propertyId, invited_by: owner.id, email: existing.email, permission_level: 'view', status: 'pending', intended_role: 'partner' });
    expect(error).toBeNull();

    const { data: claim } = await existing.client.rpc('claim_my_pending_invites');
    expect(claim).toMatchObject({ ok: true, claimed: 1 });
    expect(await shareOf(existing.id)).toEqual([{ permission_level: 'view' }]);
    expect(await roleOf(existing.id)).toBe('buyer');
  });

  test('a role-only invite, even from a platform admin, is not claimable and grants nothing', async () => {
    const email = `buyer-inr-role-${tag}@test.local`;
    const { error } = await admin
      .from('pending_invites')
      .insert({ property_id: null, invited_by: platformAdmin.id, email, permission_level: 'view', status: 'pending', intended_role: 'broker' });
    expect(error).toBeNull();

    const invitee = await createUser('buyer', `inr-role-${tag}`);
    const { data: claim } = await invitee.client.rpc('claim_my_pending_invites');
    expect(claim).toMatchObject({ ok: true, claimed: 0 });
    expect(await roleOf(invitee.id)).toBe('buyer');
    const { data: left } = await admin.from('pending_invites').select('status').eq('email', email).single();
    expect(left!.status).toBe('pending');
  });

  test('new invites default to no role; clients cannot write intended_role afterwards', async () => {
    const email = `inr-def-${tag}@test.local`;
    const { data: invite, error } = await owner.client
      .from('pending_invites')
      .insert({ property_id: propertyId, invited_by: owner.id, email, permission_level: 'view', status: 'pending' })
      .select('id, intended_role')
      .single();
    expect(error).toBeNull();
    expect(invite!.intended_role).toBe('buyer');

    const { error: roleWrite } = await owner.client.from('pending_invites').update({ intended_role: 'owner' }).eq('id', invite!.id);
    expect(roleWrite).not.toBeNull();
    const { error: permissionWrite } = await owner.client.from('pending_invites').update({ permission_level: 'edit' }).eq('id', invite!.id);
    expect(permissionWrite).toBeNull();
    const { data: stored } = await admin.from('pending_invites').select('intended_role, permission_level').eq('id', invite!.id).single();
    expect(stored).toEqual({ intended_role: 'buyer', permission_level: 'edit' });
  });

  test('share modal offers property permissions only and says the account type is unchanged', async ({ page }) => {
    await loginViaUi(page, owner.email);
    await page.goto(`/broker/properties/${propertyId}`);
    await page.getByRole('button', { name: 'שתף נכס' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('רמת הרשאה')).toBeVisible();
    await expect(dialog.getByText('תפקיד מיועד')).toHaveCount(0);
    await expect(dialog.getByText('היא אינה משנה את סוג החשבון של המוזמן')).toBeVisible();
  });
});
