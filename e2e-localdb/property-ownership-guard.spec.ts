import { expect, test } from '@playwright/test';
import { anonClient, createUser, promoteLocalAdmin, serviceClient, suffix } from './helpers';

type User = Awaited<ReturnType<typeof createUser>>;

test.describe.serial('properties — edit access never implies ownership (Supabase Local)', () => {
  const service = serviceClient();
  const tag = suffix();
  let owner: User;
  let viewer: User;
  let editor: User;
  let stranger: User;
  let agencyMember: User;
  let admin: User;
  let propertyId = '';
  const title = `נכס בעלות ${tag}`;

  async function stored() {
    const { data, error } = await service
      .from('properties')
      .select('title, broker_id, owner_id, created_by, visibility, featured, auction_sale_consent_at')
      .eq('id', propertyId)
      .single();
    expect(error).toBeNull();
    return data!;
  }

  async function expectOwnershipIntact() {
    expect(await stored()).toMatchObject({ broker_id: owner.id, owner_id: owner.id, created_by: owner.id });
  }

  test.beforeAll(async () => {
    owner = await createUser('broker', `pog-own-${tag}`);
    viewer = await createUser('buyer', `pog-view-${tag}`);
    editor = await createUser('broker', `pog-edit-${tag}`);
    stranger = await createUser('broker', `pog-str-${tag}`);
    agencyMember = await createUser('broker', `pog-agm-${tag}`);
    admin = await createUser('broker', `pog-adm-${tag}`);
    promoteLocalAdmin(admin.id);

    const { data: prop, error } = await service
      .from('properties')
      .insert({
        title,
        address: 'רחוב הבעלות 1',
        city: 'חיפה',
        broker_id: owner.id,
        owner_id: owner.id,
        created_by: owner.id,
        price: 1,
        visibility: 'private',
        featured: false,
        kind: 'apartment',
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    propertyId = prop!.id;

    const { error: shareError } = await service.from('property_shares').insert([
      { property_id: propertyId, shared_by: owner.id, shared_with: viewer.id, permission_level: 'view' },
      { property_id: propertyId, shared_by: owner.id, shared_with: editor.id, permission_level: 'edit' },
    ]);
    expect(shareError).toBeNull();

    const { data: agency, error: agencyError } = await service
      .from('agency_public_profiles')
      .insert({ owner_user_id: owner.id, slug: `pog-office-${tag}`, agency_name: `משרד ${tag}` })
      .select('id')
      .single();
    expect(agencyError).toBeNull();
    const { error: memberError } = await service.from('agency_public_broker_members').insert({
      agency_profile_id: agency!.id,
      broker_user_id: agencyMember.id,
      status: 'active',
      role: 'agent',
      consented_at: new Date().toISOString(),
    });
    expect(memberError).toBeNull();

    const { data: shares } = await service.from('property_shares').select('permission_level').eq('property_id', propertyId);
    expect((shares ?? []).map((s) => s.permission_level).sort()).toEqual(['edit', 'view']);
    const { data: adminProfile } = await service.from('profiles').select('role').eq('id', admin.id).single();
    expect(adminProfile!.role).toBe('admin');
    await expectOwnershipIntact();
  });

  test('an editor cannot take ownership, by update or upsert', async () => {
    const attempts: Record<string, unknown>[] = [
      { owner_id: editor.id },
      { broker_id: editor.id },
      { created_by: editor.id },
      { owner_id: editor.id, broker_id: editor.id, created_by: editor.id },
    ];
    for (const patch of attempts) {
      const { error } = await editor.client.from('properties').update(patch).eq('id', propertyId);
      expect(error, JSON.stringify(patch)).not.toBeNull();
      await expectOwnershipIntact();
    }
    const { error: upsertError } = await editor.client
      .from('properties')
      .upsert({ id: propertyId, title, address: 'רחוב הבעלות 1', city: 'חיפה', price: 1, kind: 'apartment', broker_id: editor.id, owner_id: editor.id });
    expect(upsertError).not.toBeNull();
    await expectOwnershipIntact();
  });

  test('an editor still edits details but cannot publish or grant access', async () => {
    const { data: edited, error } = await editor.client
      .from('properties')
      .update({ title: `${title} (עודכן)`, rooms: 4 })
      .eq('id', propertyId)
      .select('title');
    expect(error).toBeNull();
    expect(edited).toEqual([{ title: `${title} (עודכן)` }]);

    for (const patch of [{ visibility: 'public' }, { featured: true }, { auction_sale_consent_at: new Date().toISOString() }]) {
      const { error: publishError } = await editor.client.from('properties').update(patch).eq('id', propertyId);
      expect(publishError, JSON.stringify(patch)).not.toBeNull();
    }
    expect(await stored()).toMatchObject({ visibility: 'private', featured: false, auction_sale_consent_at: null });

    const { error: grantError } = await editor.client
      .from('property_shares')
      .insert({ property_id: propertyId, shared_by: editor.id, shared_with: stranger.id, permission_level: 'edit' });
    expect(grantError).not.toBeNull();
    const { data: removed } = await editor.client.from('properties').delete().eq('id', propertyId).select('id');
    expect(removed ?? []).toEqual([]);
    await expectOwnershipIntact();
  });

  test('viewer, unrelated broker, agency member and anonymous cannot change the property', async () => {
    for (const [name, client] of [
      ['viewer', viewer.client],
      ['stranger', stranger.client],
      ['agency member', agencyMember.client],
      ['anon', anonClient()],
    ] as const) {
      const { data } = await client.from('properties').update({ title: 'נחטף', owner_id: stranger.id }).eq('id', propertyId).select('id');
      expect(data ?? [], name).toEqual([]);
      const { data: titleOnly } = await client.from('properties').update({ title: 'נחטף' }).eq('id', propertyId).select('id');
      expect(titleOnly ?? [], name).toEqual([]);
    }
    expect((await stored()).title).toBe(`${title} (עודכן)`);
    await expectOwnershipIntact();
  });

  test('the owner edits and publishes, but cannot transfer ownership without a dedicated workflow', async () => {
    const { error: publishError } = await owner.client
      .from('properties')
      .update({ visibility: 'public', featured: true, status: 'for_sale' })
      .eq('id', propertyId);
    expect(publishError).toBeNull();
    expect(await stored()).toMatchObject({ visibility: 'public', featured: true });

    const { error: unpublishError } = await owner.client
      .from('properties')
      .update({ visibility: 'private', featured: false })
      .eq('id', propertyId);
    expect(unpublishError).toBeNull();

    const { error: transferError } = await owner.client.from('properties').update({ owner_id: editor.id }).eq('id', propertyId);
    expect(transferError).not.toBeNull();
    await expectOwnershipIntact();
  });

  test('a platform admin may correct ownership (administrative path)', async () => {
    const { error: toEditor } = await admin.client.from('properties').update({ owner_id: editor.id }).eq('id', propertyId);
    expect(toEditor).toBeNull();
    expect((await stored()).owner_id).toBe(editor.id);
    const { error: back } = await admin.client.from('properties').update({ owner_id: owner.id }).eq('id', propertyId);
    expect(back).toBeNull();
    await expectOwnershipIntact();
  });
});
