import { expect, test } from '@playwright/test';
import { createUser, serviceClient, suffix } from './helpers';

test.describe('Wave B+ — invite concurrency and limits', () => {
  test('parallel invites to different brokers create exactly two rows; duplicate slug fails', async () => {
    const tag = suffix();
    const owner = await createUser('broker', `conc-own-${tag}`);
    const admin = serviceClient();
    const { data: agency, error: aErr } = await admin
      .from('agency_public_profiles')
      .insert({
        owner_user_id: owner.id,
        slug: `conc-ag-${tag}`,
        agency_name: `Conc ${tag}`,
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    expect(aErr).toBeNull();

    const brokers = await Promise.all(
      [1, 2, 3].map(async (i) => {
        const u = await createUser('broker', `conc-m${i}-${tag}`);
        const slug = `conc-m${i}-${tag}`;
        await admin.from('broker_public_profiles').insert({
          user_id: u.id,
          slug,
          trade_name: `M${i}`,
          is_published: true,
          published_at: new Date().toISOString(),
        });
        return { ...u, slug };
      }),
    );

    const invite = (slug: string) =>
      owner.client.rpc('invite_agency_member', {
        p_agency_profile_id: agency!.id,
        p_broker_slug: slug,
        p_role: 'agent',
      });

    const [r1, r2] = await Promise.all([invite(brokers[0]!.slug), invite(brokers[1]!.slug)]);
    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();

    const dup = await invite(brokers[0]!.slug);
    expect(dup.error?.message).toMatch(/already_member/);

    const { data: rows, error: cErr } = await admin
      .from('agency_public_broker_members')
      .select('broker_user_id')
      .eq('agency_profile_id', agency!.id)
      .eq('status', 'invited');
    expect(cErr).toBeNull();
    expect(rows).toHaveLength(2);
  });

  test('independent inviters do not share daily counters', async () => {
    const tag = suffix();
    const admin = serviceClient();
    const ownerA = await createUser('broker', `ind-a-${tag}`);
    const ownerB = await createUser('broker', `ind-b-${tag}`);
    const { data: agA } = await admin
      .from('agency_public_profiles')
      .insert({
        owner_user_id: ownerA.id,
        slug: `ind-ag-a-${tag}`,
        agency_name: 'A',
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    const { data: agB } = await admin
      .from('agency_public_profiles')
      .insert({
        owner_user_id: ownerB.id,
        slug: `ind-ag-b-${tag}`,
        agency_name: 'B',
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    const mk = async (i: number) => {
      const u = await createUser('broker', `ind-t${i}-${tag}`);
      const slug = `ind-t${i}-${tag}`;
      await admin.from('broker_public_profiles').insert({
        user_id: u.id,
        slug,
        trade_name: `T${i}`,
        is_published: true,
        published_at: new Date().toISOString(),
      });
      return slug;
    };
    const slugA = await mk(1);
    const slugB = await mk(2);

    const [ra, rb] = await Promise.all([
      ownerA.client.rpc('invite_agency_member', {
        p_agency_profile_id: agA!.id,
        p_broker_slug: slugA,
        p_role: 'agent',
      }),
      ownerB.client.rpc('invite_agency_member', {
        p_agency_profile_id: agB!.id,
        p_broker_slug: slugB,
        p_role: 'agent',
      }),
    ]);
    expect(ra.error).toBeNull();
    expect(rb.error).toBeNull();
  });

  test('daily invite cap: 26 parallel invites allow at most 25 successes per inviter', async () => {
    const tag = suffix();
    const owner = await createUser('broker', `daily-own-${tag}`);
    const admin = serviceClient();
    const { data: agency, error: aErr } = await admin
      .from('agency_public_profiles')
      .insert({
        owner_user_id: owner.id,
        slug: `daily-ag-${tag}`,
        agency_name: `Daily ${tag}`,
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    expect(aErr).toBeNull();

    const brokers = await Promise.all(
      Array.from({ length: 26 }, (_, i) =>
        (async () => {
          const u = await createUser('broker', `daily-m${i}-${tag}`);
          const slug = `daily-m${i}-${tag}`;
          await admin.from('broker_public_profiles').insert({
            user_id: u.id,
            slug,
            trade_name: `D${i}`,
            is_published: true,
            published_at: new Date().toISOString(),
          });
          return slug;
        })(),
      ),
    );

    const results = await Promise.all(
      brokers.map((slug) =>
        owner.client.rpc('invite_agency_member', {
          p_agency_profile_id: agency!.id,
          p_broker_slug: slug,
          p_role: 'agent',
        }),
      ),
    );

    const ok = results.filter((r) => !r.error).length;
    const limited = results.filter((r) => r.error?.message?.includes('daily_invite_limit')).length;
    expect(ok).toBe(25);
    expect(limited).toBe(1);

    const { count, error: rowErr } = await admin
      .from('agency_public_broker_members')
      .select('broker_user_id', { count: 'exact', head: true })
      .eq('agency_profile_id', agency!.id)
      .eq('status', 'invited');
    expect(rowErr).toBeNull();
    expect(count).toBe(25);
  });
});