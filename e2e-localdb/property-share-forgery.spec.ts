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
    const { data: hijacked } = await colleague.client
      .from('pending_invites')
      .update({ email: colleague.email })
      .eq('property_id', propertyId)
      .select('id');
    expect(hijacked ?? []).toEqual([]);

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
});
