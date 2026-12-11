import { expect, test } from '@playwright/test';
import { anonClient, createUser, serviceClient, suffix } from './helpers';

/**
 * Marketing GRANT + RLS security (Supabase Local). Mirrors prod grant model after 20261222103000.
 */
test.describe('marketing listings — grants + RLS', () => {
  const admin = serviceClient();

  test('broker A owns draft; broker B and anon cannot read or mutate', async () => {
    const tag = suffix();
    const brokerA = await createUser('broker', `mkta-${tag}`);
    const brokerB = await createUser('broker', `mktb-${tag}`);

    const { data: prop, error: pErr } = await admin
      .from('properties')
      .insert({
        title: `Sec ${tag}`,
        address: 'רחוב 1',
        city: 'תל אביב',
        broker_id: brokerA.id,
        owner_id: brokerA.id,
        created_by: brokerA.id,
        price: 1,
        visibility: 'private',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();
    expect(pErr).toBeNull();

    const { data: unit } = await admin
      .from('property_units')
      .insert({
        property_id: prop!.id,
        broker_id: brokerA.id,
        unit_number: `U${tag}`,
        unit_status: 'available',
        monthly_rent: 5000,
      })
      .select('id')
      .single();

    const { data: listing, error: lErr } = await brokerA.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'rent',
        lifecycle_status: 'draft',
        title: `Draft ${tag}`,
      })
      .select('id, lifecycle_status')
      .single();
    expect(lErr).toBeNull();
    const listingId = listing!.id as string;

    const bRead = await brokerB.client.from('marketing_listings').select('id').eq('id', listingId);
    expect(bRead.data ?? []).toHaveLength(0);

    const bUpdate = await brokerB.client
      .from('marketing_listings')
      .update({ title: 'stolen' })
      .eq('id', listingId)
      .select();
    expect(bUpdate.error ?? (bUpdate.data?.length ?? 0) === 0).toBeTruthy();

    const bDelete = await brokerB.client.from('marketing_listings').delete().eq('id', listingId).select();
    expect(bDelete.error ?? (bDelete.data?.length ?? 0) === 0).toBeTruthy();

    const anonPeek = await anonClient().from('marketing_listings').select('id').eq('id', listingId);
    expect(anonPeek.error ?? (anonPeek.data?.length ?? 0) === 0).toBeTruthy();

    const aRead = await brokerA.client.from('marketing_listings').select('title').eq('id', listingId).single();
    expect(aRead.data?.title).toBe(`Draft ${tag}`);

    await admin.from('marketing_listings').delete().eq('id', listingId);
    await admin.from('property_units').delete().eq('id', unit!.id);
    await admin.from('properties').delete().eq('id', prop!.id);
  });

  test('published listing readable via public view only; draft hidden from anon', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `mktpub-${tag}`);
    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `Pub ${tag}`,
        address: 'רחוב 2',
        city: 'חיפה',
        broker_id: broker.id,
        owner_id: broker.id,
        created_by: broker.id,
        price: 1,
        visibility: 'public',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();

    const { data: unitDraft } = await admin
      .from('property_units')
      .insert({
        property_id: prop!.id,
        broker_id: broker.id,
        unit_number: `D${tag}`,
        unit_status: 'available',
      })
      .select('id')
      .single();
    const { data: unitPub } = await admin
      .from('property_units')
      .insert({
        property_id: prop!.id,
        broker_id: broker.id,
        unit_number: `L${tag}`,
        unit_status: 'available',
      })
      .select('id')
      .single();

    const { data: draft } = await broker.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unitDraft!.id,
        listing_type: 'rent',
        lifecycle_status: 'draft',
        title: `Hidden ${tag}`,
      })
      .select('id')
      .single();

    const { data: published, error: pubErr } = await broker.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unitPub!.id,
        listing_type: 'rent',
        lifecycle_status: 'published',
        title: `Live ${tag}`,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    expect(pubErr).toBeNull();

    const anonDraft = await anonClient()
      .from('public_marketing_listings')
      .select('id')
      .eq('id', draft!.id);
    expect(anonDraft.data ?? []).toHaveLength(0);

    const anonPub = await anonClient()
      .from('public_marketing_listings')
      .select('id, title')
      .eq('id', published!.id)
      .maybeSingle();
    expect(anonPub.data?.title).toBe(`Live ${tag}`);

    await admin.from('marketing_listings').delete().in('id', [draft!.id, published!.id]);
    await admin.from('property_units').delete().in('id', [unitDraft!.id, unitPub!.id]);
    await admin.from('properties').delete().eq('id', prop!.id);
  });

  test('events: manager read only; cross-account SELECT empty; direct INSERT blocked by RLS', async () => {
    const tag = suffix();
    const brokerA = await createUser('broker', `evta-${tag}`);
    const brokerB = await createUser('broker', `evtb-${tag}`);

    const { data: prop } = await admin
      .from('properties')
      .insert({
        title: `Ev ${tag}`,
        address: 'רחוב 3',
        city: 'ירושלים',
        broker_id: brokerA.id,
        owner_id: brokerA.id,
        created_by: brokerA.id,
        price: 1,
        visibility: 'public',
        kind: 'apartment',
        status: 'for_rent',
      })
      .select('id')
      .single();

    const { data: unit } = await admin
      .from('property_units')
      .insert({
        property_id: prop!.id,
        broker_id: brokerA.id,
        unit_number: `E${tag}`,
        unit_status: 'available',
      })
      .select('id')
      .single();

    const { data: listing } = await brokerA.client
      .from('marketing_listings')
      .insert({
        property_id: prop!.id,
        unit_id: unit!.id,
        listing_type: 'rent',
        lifecycle_status: 'published',
        title: `Ev ${tag}`,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    const listingId = listing!.id as string;
    await admin.from('marketing_listing_events').insert({
      listing_id: listingId,
      event_type: 'listing_view',
      session_key: `sess-${tag}-12345678`,
      metadata: {},
    });

    const bEvents = await brokerB.client.from('marketing_listing_events').select('id').eq('listing_id', listingId);
    expect(bEvents.data ?? []).toHaveLength(0);

    const directInsert = await brokerB.client.from('marketing_listing_events').insert({
      listing_id: listingId,
      event_type: 'listing_view',
      session_key: `hack-${tag}-12345678`,
    });
    expect(directInsert.error).toBeTruthy();

    const aEvents = await brokerA.client.from('marketing_listing_events').select('id').eq('listing_id', listingId);
    expect((aEvents.data ?? []).length).toBeGreaterThan(0);

    await admin.from('marketing_listing_events').delete().eq('listing_id', listingId);
    await admin.from('marketing_listings').delete().eq('id', listingId);
    await admin.from('property_units').delete().eq('id', unit!.id);
    await admin.from('properties').delete().eq('id', prop!.id);
  });
});