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
  let coManager: User;
  let propertyId = '';
  let editorPropertyId = '';
  let unitId = '';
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

  function expectForbidden(error: { code?: string; message?: string } | null, reason: string, label = reason) {
    expect(error, label).not.toBeNull();
    expect(error!.code, label).toBe('42501');
    expect(error!.message, label).toContain(reason);
  }

  test.beforeAll(async () => {
    owner = await createUser('broker', `pog-own-${tag}`);
    viewer = await createUser('buyer', `pog-view-${tag}`);
    editor = await createUser('broker', `pog-edit-${tag}`);
    stranger = await createUser('broker', `pog-str-${tag}`);
    agencyMember = await createUser('broker', `pog-agm-${tag}`);
    admin = await createUser('broker', `pog-adm-${tag}`);
    coManager = await createUser('broker', `pog-com-${tag}`);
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
      { property_id: propertyId, shared_by: owner.id, shared_with: coManager.id, permission_level: 'admin' },
    ]);
    expect(shareError).toBeNull();

    const { data: unit, error: unitError } = await service
      .from('property_units')
      .insert({ property_id: propertyId, broker_id: owner.id, unit_number: '1', unit_status: 'available', monthly_rent: 5000 })
      .select('id')
      .single();
    expect(unitError).toBeNull();
    unitId = unit!.id;
    const { data: own, error: ownError } = await service
      .from('properties')
      .insert({ title: `נכס העורך ${tag}`, address: 'רחוב אחר 2', city: 'חיפה', broker_id: editor.id, owner_id: editor.id, created_by: editor.id, price: 1, visibility: 'private', kind: 'apartment' })
      .select('id')
      .single();
    expect(ownError).toBeNull();
    editorPropertyId = own!.id;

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
    expect((shares ?? []).map((s) => s.permission_level).sort()).toEqual(['admin', 'edit', 'view']);
    const { count: unitCount } = await service.from('property_units').select('id', { count: 'exact', head: true }).eq('property_id', propertyId);
    expect(unitCount).toBe(1);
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
      expectForbidden(error, 'properties_ownership_change_forbidden', JSON.stringify(patch));
      await expectOwnershipIntact();
    }
    const { error: upsertError } = await editor.client
      .from('properties')
      .upsert({ id: propertyId, title, address: 'רחוב הבעלות 1', city: 'חיפה', price: 1, kind: 'apartment', broker_id: editor.id, owner_id: editor.id });
    expectForbidden(upsertError, 'properties_ownership_change_forbidden');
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

    const now = new Date().toISOString();
    for (const [actor, patch] of [
      [editor, { visibility: 'public' }],
      [editor, { visibility: 'auction' }],
      [editor, { featured: true }],
      [editor, { auction_sale_consent_at: now }],
      [editor, { auction_rent_consent_at: now }],
      [coManager, { visibility: 'public', featured: true, status: 'for_sale' }],
    ] as const) {
      const { error: publishError } = await actor.client.from('properties').update(patch).eq('id', propertyId);
      expectForbidden(publishError, 'properties_publish_forbidden', `${actor.email} ${JSON.stringify(patch)}`);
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

  test('an editor cannot re-list a public property by flipping its status, but may reduce exposure', async () => {
    expect((await service.from('properties').update({ visibility: 'public', featured: true, status: 'sold' }).eq('id', propertyId)).error).toBeNull();
    const { error: relist } = await editor.client.from('properties').update({ status: 'for_sale' }).eq('id', propertyId);
    expectForbidden(relist, 'properties_publish_forbidden');
    const { error: reduce } = await editor.client.from('properties').update({ featured: false }).eq('id', propertyId);
    expect(reduce).toBeNull();
    expect(await stored()).toMatchObject({ visibility: 'public', featured: false });
    expect((await service.from('properties').update({ visibility: 'private', status: 'for_rent' }).eq('id', propertyId)).error).toBeNull();
  });

  test('an editor edits units but cannot move them to their own property or delete them', async () => {
    const { data: edited, error } = await editor.client.from('property_units').update({ monthly_rent: 5200 }).eq('id', unitId).select('monthly_rent');
    expect(error).toBeNull();
    expect(edited).toEqual([{ monthly_rent: 5200 }]);

    const { error: moveError } = await editor.client.from('property_units').update({ property_id: editorPropertyId }).eq('id', unitId);
    expectForbidden(moveError, 'property_unit_move_forbidden');
    const { data: deleted } = await editor.client.from('property_units').delete().eq('id', unitId).select('id');
    expect(deleted ?? []).toEqual([]);
    const { data: unit } = await service.from('property_units').select('property_id').eq('id', unitId).single();
    expect(unit!.property_id).toBe(propertyId);
  });

  test('marketing listings: editors draft under their own name; only the owner publishes', async () => {
    const { data: draft, error } = await editor.client
      .from('marketing_listings')
      .insert({ property_id: propertyId, unit_id: unitId, listing_type: 'rent', lifecycle_status: 'draft', title: `מודעה ${tag}`, created_by: owner.id })
      .select('id, created_by')
      .single();
    expect(error).toBeNull();
    expect(draft!.created_by).toBe(editor.id);

    const { error: forge } = await editor.client.from('marketing_listings').update({ created_by: owner.id }).eq('id', draft!.id);
    expectForbidden(forge, 'marketing_listing_identity_immutable');
    for (const actor of [editor, coManager]) {
      const { error: publish } = await actor.client.from('marketing_listings').update({ lifecycle_status: 'published' }).eq('id', draft!.id);
      expectForbidden(publish, 'marketing_listing_publish_forbidden', actor.email);
    }
    const { error: direct } = await editor.client
      .from('marketing_listings')
      .insert({ property_id: propertyId, unit_id: unitId, listing_type: 'rent', lifecycle_status: 'published', title: `מודעה ישירה ${tag}` });
    expectForbidden(direct, 'marketing_listing_publish_forbidden');
    const { data: leaked } = await anonClient().from('public_marketing_listings').select('id').ilike('title', `%${tag}%`);
    expect(leaked ?? []).toEqual([]);

    const { error: ownerPublish } = await owner.client.from('marketing_listings').update({ lifecycle_status: 'published' }).eq('id', draft!.id);
    expect(ownerPublish).toBeNull();
    const { data: visible } = await anonClient().from('public_marketing_listings').select('broker_user_id').eq('id', draft!.id);
    expect(visible).toEqual([{ broker_user_id: editor.id }]);

    for (const patch of [{ title: `פרסום מזויף ${tag}` }, { asking_price: 1 }, { contact_profile_id: editor.id }]) {
      const { error: liveEdit } = await editor.client.from('marketing_listings').update(patch).eq('id', draft!.id);
      expectForbidden(liveEdit, 'marketing_listing_published_owner_only', JSON.stringify(patch));
    }
    const { data: liveDelete } = await editor.client.from('marketing_listings').delete().eq('id', draft!.id).select('id');
    expect(liveDelete ?? []).toEqual([]);
    const { error: pause } = await editor.client.from('marketing_listings').update({ lifecycle_status: 'paused' }).eq('id', draft!.id);
    expect(pause).toBeNull();
    const { error: republish } = await editor.client.from('marketing_listings').update({ lifecycle_status: 'published' }).eq('id', draft!.id);
    expectForbidden(republish, 'marketing_listing_publish_forbidden');
    expect((await service.from('marketing_listings').update({ lifecycle_status: 'removed' }).eq('id', draft!.id)).error).toBeNull();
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
    expectForbidden(transferError, 'properties_ownership_change_forbidden');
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
