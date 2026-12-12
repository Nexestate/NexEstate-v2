import { expect, test } from '@playwright/test';
import { createUser, serviceClient, suffix } from './helpers';

type User = Awaited<ReturnType<typeof createUser>>;

test.describe.serial('property_shares / pending_invites — no forged access (Supabase Local)', () => {
  const admin = serviceClient();
  const tag = suffix();
  let owner: User;
  let attacker: User;
  let buyerAttacker: User;
  let colleague: User;
  let recipient: User;
  let propertyId = '';
  let unitId = '';

  test.beforeAll(async () => {
    owner = await createUser('broker', `psf-own-${tag}`);
    attacker = await createUser('broker', `psf-att-${tag}`);
    buyerAttacker = await createUser('buyer', `psf-buy-${tag}`);
    colleague = await createUser('broker', `psf-col-${tag}`);
    recipient = await createUser('buyer', `psf-rcp-${tag}`);

    const { data: prop, error } = await admin
      .from('properties')
      .insert({
        title: `נכס שיתוף ${tag}`,
        address: 'רחוב השיתוף 1',
        city: 'חיפה',
        broker_id: owner.id,
        owner_id: owner.id,
        created_by: owner.id,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    propertyId = prop!.id;
    const { data: unit, error: unitError } = await admin
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: owner.id, unit_number: '1', unit_status: 'occupied', monthly_rent: 4000 })
      .select('id')
      .single();
    expect(unitError).toBeNull();
    unitId = unit!.id;

    const { data: seeded } = await admin.from('properties').select('id').eq('id', propertyId);
    expect(seeded).toHaveLength(1);
  });

  async function sharesOnProperty() {
    const { data, error } = await admin.from('property_shares').select('shared_with, shared_by, permission_level').eq('property_id', propertyId);
    expect(error).toBeNull();
    return data ?? [];
  }

  test('a stranger cannot share someone else’s property with themselves', async () => {
    for (const actor of [attacker, buyerAttacker]) {
      const { error } = await actor.client.from('property_shares').insert({
        property_id: propertyId,
        shared_by: actor.id,
        shared_with: actor.id,
        permission_level: 'admin',
      });
      expect(error, `${actor.email} forged share`).not.toBeNull();
    }
    expect(await sharesOnProperty()).toEqual([]);

    const { data: visible } = await attacker.client.from('properties').select('id').eq('id', propertyId);
    expect(visible).toEqual([]);
    const { data: changed } = await attacker.client
      .from('property_units')
      .update({ monthly_rent: 1 })
      .eq('id', unitId)
      .select('id');
    expect(changed ?? []).toEqual([]);
    const { data: unit } = await admin.from('property_units').select('monthly_rent').eq('id', unitId).single();
    expect(Number(unit!.monthly_rent)).toBe(4000);
  });

  test('a stranger cannot self-invite and claim the property or a higher role', async () => {
    const { error: selfInvite } = await buyerAttacker.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: buyerAttacker.id,
      email: buyerAttacker.email,
      permission_level: 'admin',
      status: 'pending',
      intended_role: 'owner',
    });
    expect(selfInvite).not.toBeNull();

    const { error: otherEmail } = await attacker.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: attacker.id,
      email: `psf-alt-${tag}@test.local`,
      permission_level: 'admin',
      status: 'pending',
      intended_role: 'owner',
    });
    expect(otherEmail).not.toBeNull();

    const { data: claim, error: claimError } = await buyerAttacker.client.rpc('claim_my_pending_invites');
    expect(claimError).toBeNull();
    expect(claim).toMatchObject({ ok: true, claimed: 0 });
    const { data: profile } = await admin.from('profiles').select('role').eq('id', buyerAttacker.id).single();
    expect(profile!.role).toBe('buyer');
    expect(await sharesOnProperty()).toEqual([]);
  });

  test('the owner shares and invites as before; others cannot read or hijack them', async () => {
    const { error: shareError } = await owner.client.from('property_shares').insert({
      property_id: propertyId,
      shared_by: owner.id,
      shared_with: recipient.id,
      permission_level: 'edit',
    });
    expect(shareError).toBeNull();
    expect(await sharesOnProperty()).toEqual([{ shared_with: recipient.id, shared_by: owner.id, permission_level: 'edit' }]);

    const inviteEmail = `psf-new-${tag}@test.local`;
    const { error: inviteError } = await owner.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: owner.id,
      email: inviteEmail,
      permission_level: 'view',
      status: 'pending',
      intended_role: 'partner',
    });
    expect(inviteError).toBeNull();
    const { data: ownInvites } = await owner.client.from('pending_invites').select('email').eq('property_id', propertyId);
    expect(ownInvites).toEqual([{ email: inviteEmail }]);

    const { data: leaked } = await colleague.client.from('pending_invites').select('email').eq('property_id', propertyId);
    expect(leaked).toEqual([]);
    await colleague.client.from('pending_invites').update({ email: colleague.email }).eq('property_id', propertyId);
    await owner.client.from('pending_invites').update({ email: colleague.email, invited_by: colleague.id }).eq('property_id', propertyId);
    const { data: stored } = await admin.from('pending_invites').select('email, invited_by').eq('property_id', propertyId);
    expect(stored).toEqual([{ email: inviteEmail, invited_by: owner.id }]);

    await buyerAttacker.client.from('profiles').update({ email: inviteEmail }).eq('id', buyerAttacker.id);
    const { data: attackerProfile } = await admin.from('profiles').select('email').eq('id', buyerAttacker.id).single();
    expect(attackerProfile!.email).toBe(buyerAttacker.email);
    const { data: spoofClaim } = await buyerAttacker.client.rpc('claim_my_pending_invites');
    expect(spoofClaim).toMatchObject({ ok: true, claimed: 0 });
    expect((await sharesOnProperty()).map((s) => s.shared_with)).toEqual([recipient.id]);

    const { error: ownerSelf } = await owner.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: owner.id,
      email: owner.email,
      permission_level: 'view',
      status: 'pending',
      intended_role: 'owner',
    });
    expect(ownerSelf).not.toBeNull();
  });

  test('an edit-level recipient sees the property but cannot raise their own level or re-share', async () => {
    const { data: visible } = await recipient.client.from('properties').select('id').eq('id', propertyId);
    expect(visible).toEqual([{ id: propertyId }]);

    const { data: raised } = await recipient.client
      .from('property_shares')
      .update({ permission_level: 'admin' })
      .eq('property_id', propertyId)
      .eq('shared_with', recipient.id)
      .select('id');
    expect(raised ?? []).toEqual([]);

    const { error: reshare } = await recipient.client.from('property_shares').insert({
      property_id: propertyId,
      shared_by: recipient.id,
      shared_with: colleague.id,
      permission_level: 'edit',
    });
    expect(reshare).not.toBeNull();
    expect(await sharesOnProperty()).toEqual([{ shared_with: recipient.id, shared_by: owner.id, permission_level: 'edit' }]);
  });

  test('owner changes the level; an admin-level recipient may re-share; a recipient may leave', async () => {
    const { data: updated, error } = await owner.client
      .from('property_shares')
      .update({ permission_level: 'admin' })
      .eq('property_id', propertyId)
      .eq('shared_with', recipient.id)
      .select('permission_level');
    expect(error).toBeNull();
    expect(updated).toEqual([{ permission_level: 'admin' }]);

    const { error: reshare } = await recipient.client.from('property_shares').insert({
      property_id: propertyId,
      shared_by: recipient.id,
      shared_with: colleague.id,
      permission_level: 'view',
    });
    expect(reshare).toBeNull();

    const { data: ownerView } = await owner.client.from('property_shares').select('shared_with').eq('property_id', propertyId);
    expect((ownerView ?? []).map((s) => s.shared_with).sort()).toEqual([recipient.id, colleague.id].sort());

    const { error: identityChange } = await recipient.client
      .from('property_shares')
      .update({ shared_by: owner.id })
      .eq('property_id', propertyId)
      .eq('shared_with', colleague.id);
    expect(identityChange).not.toBeNull();
    const { data: raisedByOwner } = await owner.client
      .from('property_shares')
      .update({ permission_level: 'edit' })
      .eq('property_id', propertyId)
      .eq('shared_with', colleague.id)
      .select('permission_level, shared_by');
    expect(raisedByOwner).toEqual([{ permission_level: 'edit', shared_by: recipient.id }]);

    const { data: left, error: leaveError } = await colleague.client
      .from('property_shares')
      .delete()
      .eq('property_id', propertyId)
      .eq('shared_with', colleague.id)
      .select('id');
    expect(leaveError).toBeNull();
    expect(left).toHaveLength(1);
    expect((await sharesOnProperty()).map((s) => s.shared_with)).toEqual([recipient.id]);
  });

  test('invites sent by a revoked admin recipient can no longer be claimed', async () => {
    const staleTag = `psf-stale-${tag}`;
    const { error: inviteError } = await recipient.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: recipient.id,
      email: `buyer-${staleTag}@test.local`,
      permission_level: 'admin',
      status: 'pending',
      intended_role: 'buyer',
    });
    expect(inviteError).toBeNull();

    const { data: revoked } = await owner.client
      .from('property_shares')
      .delete()
      .eq('property_id', propertyId)
      .eq('shared_with', recipient.id)
      .select('id');
    expect(revoked).toHaveLength(1);

    const invitee = await createUser('buyer', staleTag);
    const { data: claim } = await invitee.client.rpc('claim_my_pending_invites');
    expect(claim).toMatchObject({ ok: true, claimed: 0 });
    expect(await sharesOnProperty()).toEqual([]);

    const { data: cancelled, error: cancelError } = await recipient.client
      .from('pending_invites')
      .update({ status: 'cancelled' })
      .eq('property_id', propertyId)
      .eq('invited_by', recipient.id)
      .select('status');
    expect(cancelError).toBeNull();
    expect(cancelled).toEqual([{ status: 'cancelled' }]);
  });

  test('an invite never rewrites an existing share granted by someone else', async () => {
    for (const [sharedWith, level] of [[colleague.id, 'view'], [recipient.id, 'admin']] as const) {
      const { error } = await owner.client.from('property_shares').insert({
        property_id: propertyId,
        shared_by: owner.id,
        shared_with: sharedWith,
        permission_level: level,
      });
      expect(error).toBeNull();
    }
    const { error: inviteError } = await recipient.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: recipient.id,
      email: colleague.email,
      permission_level: 'admin',
      status: 'pending',
      intended_role: 'buyer',
    });
    expect(inviteError).toBeNull();
    await colleague.client.rpc('claim_my_pending_invites');
    const { data: share } = await admin
      .from('property_shares')
      .select('permission_level, shared_by')
      .eq('property_id', propertyId)
      .eq('shared_with', colleague.id)
      .single();
    expect(share).toEqual({ permission_level: 'view', shared_by: owner.id });
  });

  test('signing up with an invited email claims the share when the email is confirmed', async () => {
    const lateTag = `psf-late-${tag}`;
    const { error } = await owner.client.from('pending_invites').insert({
      property_id: propertyId,
      invited_by: owner.id,
      email: `buyer-${lateTag}@test.local`,
      permission_level: 'view',
      status: 'pending',
      intended_role: 'buyer',
    });
    expect(error).toBeNull();

    const invitee = await createUser('buyer', lateTag);
    const { data: share } = await admin
      .from('property_shares')
      .select('permission_level, shared_by')
      .eq('property_id', propertyId)
      .eq('shared_with', invitee.id);
    expect(share).toEqual([{ permission_level: 'view', shared_by: owner.id }]);
    const { data: invite } = await admin.from('pending_invites').select('status').eq('email', `buyer-${lateTag}@test.local`).single();
    expect(invite!.status).toBe('claimed');
  });
});
