import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { createUser, LOCAL_ANON, LOCAL_URL, loginViaUi, serviceClient, suffix } from './helpers';

type User = Awaited<ReturnType<typeof createUser>>;

/** Local Edge runtime has no RESEND_API_KEY: an authorized request ends in `email_not_sent`, so nothing is ever mailed. */
test.describe.serial('notify-share — server-side authorization (Supabase Local, mocked delivery)', () => {
  const admin = serviceClient();
  const tag = suffix();
  let owner: User;
  let stranger: User;
  let recipient: User;
  let flooder: User;
  let propertyId = '';
  let floodPropertyId = '';
  const invites: Record<'active' | 'expired' | 'cancelled' | 'forged' | 'limited' | 'dup' | 'flood', string> = {
    active: '', expired: '', cancelled: '', forged: '', limited: '', dup: '', flood: '',
  };
  let shareId = '';
  let expiredShareId = '';

  async function token(user: User) {
    const { data } = await user.client.auth.getSession();
    return data.session!.access_token;
  }

  async function call(body: unknown, bearer?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: LOCAL_ANON };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    const res = await fetch(`${LOCAL_URL}/functions/v1/notify-share`, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }

  async function property(brokerId: string, title: string) {
    const { data, error } = await admin
      .from('properties')
      .insert({ title, address: 'רחוב ההתראות 1', city: 'חיפה', broker_id: brokerId, owner_id: brokerId, created_by: brokerId, price: 1, visibility: 'private', kind: 'apartment' })
      .select('id')
      .single();
    expect(error).toBeNull();
    return data!.id as string;
  }

  async function invite(row: Record<string, unknown>) {
    const { data, error } = await admin
      .from('pending_invites')
      .insert({ property_id: propertyId, invited_by: owner.id, permission_level: 'view', status: 'pending', ...row })
      .select('id')
      .single();
    expect(error).toBeNull();
    return data!.id as string;
  }

  async function deliveries(actorId: string) {
    const { data, error } = await admin.from('notify_share_deliveries').select('idempotency_key, recipient_email').eq('actor_id', actorId);
    expect(error).toBeNull();
    return data ?? [];
  }

  test.beforeAll(async () => {
    owner = await createUser('broker', `ns-own-${tag}`);
    stranger = await createUser('broker', `ns-str-${tag}`);
    recipient = await createUser('buyer', `ns-rcp-${tag}`);
    flooder = await createUser('broker', `ns-fld-${tag}`);
    propertyId = await property(owner.id, `<img src=x onerror=alert(1)> נכס ${tag}`);
    floodPropertyId = await property(flooder.id, `נכס הצפה ${tag}`);

    const past = new Date(Date.now() - 86_400_000).toISOString();
    invites.active = await invite({ email: `new-${tag}@test.local` });
    invites.expired = await invite({ email: `old-${tag}@test.local`, expires_at: past });
    invites.cancelled = await invite({ email: `gone-${tag}@test.local`, status: 'cancelled' });
    invites.forged = await invite({ email: `victim-${tag}@example.com`, invited_by: stranger.id });
    invites.limited = await invite({ email: `lim-${tag}@test.local` });
    invites.dup = await invite({ email: `dup-${tag}@test.local` });
    invites.flood = await invite({ email: `fl-${tag}@test.local`, property_id: floodPropertyId, invited_by: flooder.id });

    const { data: share, error: shareError } = await admin
      .from('property_shares')
      .insert({ property_id: propertyId, shared_by: owner.id, shared_with: recipient.id, permission_level: 'view' })
      .select('id')
      .single();
    expect(shareError).toBeNull();
    shareId = share!.id;
    const other = await createUser('buyer', `ns-old-${tag}`);
    const { data: expired, error: expiredError } = await admin
      .from('property_shares')
      .insert({ property_id: propertyId, shared_by: owner.id, shared_with: other.id, permission_level: 'view', expires_at: past })
      .select('id')
      .single();
    expect(expiredError).toBeNull();
    expiredShareId = expired!.id;

    const { count: inviteCount } = await admin.from('pending_invites').select('id', { count: 'exact', head: true }).in('id', Object.values(invites));
    expect(inviteCount).toBe(7);
    const { count: shareCount } = await admin.from('property_shares').select('id', { count: 'exact', head: true }).eq('property_id', propertyId);
    expect(shareCount).toBe(2);
  });

  test.afterAll(async () => {
    await admin.from('notify_share_deliveries').delete().in('actor_id', [owner.id, stranger.id, flooder.id]);
  });

  test('unauthenticated callers are rejected before any lookup', async () => {
    expect((await call({ inviteId: invites.active })).status).toBe(401);
    const anon = await call({ inviteId: invites.active }, LOCAL_ANON);
    expect(anon.status).toBe(401);
    expect(anon.body.code).toBe('not_authenticated');
  });

  test('client-supplied recipients, templates and URLs are refused outright', async () => {
    const t = await token(owner);
    for (const body of [
      {},
      { recipientEmail: `x-${tag}@example.com`, sharedByUserId: owner.id, entityId: propertyId, entityName: 'x' },
      { inviteId: invites.active, recipientEmail: `x-${tag}@example.com` },
      { inviteId: invites.active, subject: 'Urgent', accessLink: 'https://evil.example/phish' },
      { inviteId: invites.active, shareId },
      { inviteId: 'not-a-uuid' },
    ]) {
      const res = await call(body, t);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.code).toBe('invalid_request');
    }
  });

  test('the inviter or sharer reaches delivery for their own live records', async () => {
    const t = await token(owner);
    for (const body of [{ inviteId: invites.active }, { shareId }]) {
      const res = await call(body, t);
      expect(res.status, JSON.stringify(body)).toBe(200);
      expect(res.body).toMatchObject({ success: false, code: 'email_not_sent' });
    }
    expect(await deliveries(owner.id)).toEqual([]);
  });

  test('other accounts cannot trigger mail for records they do not own; unknown ids look identical', async () => {
    const strangerToken = await token(stranger);
    const recipientToken = await token(recipient);
    const cases: Array<[unknown, string]> = [
      [{ inviteId: invites.active }, strangerToken],
      [{ shareId }, strangerToken],
      [{ shareId }, recipientToken],
      [{ inviteId: invites.forged }, strangerToken],
      [{ inviteId: crypto.randomUUID() }, strangerToken],
      [{ shareId: crypto.randomUUID() }, await token(owner)],
    ];
    for (const [body, t] of cases) {
      const res = await call(body, t);
      expect(res.status, JSON.stringify(body)).toBe(403);
      expect(res.body.code).toBe('not_authorized');
    }
    expect(await deliveries(stranger.id)).toEqual([]);
  });

  test('expired, cancelled and expired-share records are not notifiable', async () => {
    const t = await token(owner);
    for (const body of [{ inviteId: invites.expired }, { inviteId: invites.cancelled }, { shareId: expiredShareId }]) {
      const res = await call(body, t);
      expect(res.status, JSON.stringify(body)).toBe(409);
      expect(res.body.code).toBe('not_active');
    }
  });

  test('a repeat inside the cooldown window is an idempotent no-op', async () => {
    const bucket = Math.floor(Date.now() / 600_000);
    const rows = [bucket, bucket + 1].map((b) => ({
      actor_id: owner.id,
      idempotency_key: `invite:${invites.dup}:${b}`,
      recipient_email: 'seed',
      entity_id: propertyId,
      is_invitation: true,
    }));
    expect((await admin.from('notify_share_deliveries').insert(rows)).error).toBeNull();
    const res = await call({ inviteId: invites.dup }, await token(owner));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, duplicate: true });
  });

  test('per-invite daily limit and per-user hourly limit return 429', async () => {
    const bucket = Math.floor(Date.now() / 600_000);
    const perInvite = [10, 20, 30].map((ago) => ({
      actor_id: owner.id,
      idempotency_key: `invite:${invites.limited}:${bucket - ago}`,
      recipient_email: 'seed',
      entity_id: propertyId,
      is_invitation: true,
    }));
    expect((await admin.from('notify_share_deliveries').insert(perInvite)).error).toBeNull();
    const limited = await call({ inviteId: invites.limited }, await token(owner));
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('rate_limited');

    const perActor = Array.from({ length: 20 }, (_, i) => ({
      actor_id: flooder.id,
      idempotency_key: `invite:${crypto.randomUUID()}:${i}`,
      recipient_email: 'seed',
      entity_id: floodPropertyId,
      is_invitation: true,
    }));
    expect((await admin.from('notify_share_deliveries').insert(perActor)).error).toBeNull();
    const flooded = await call({ inviteId: invites.flood }, await token(flooder));
    expect(flooded.status).toBe(429);
    expect(flooded.body.code).toBe('rate_limited');
  });

  test('a recipient address with a display name or list is refused before any reservation', async () => {
    const id = await invite({ email: `Verify at evil.example <victim-${tag}@test.local>` });
    const res = await call({ inviteId: id }, await token(owner));
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('invalid_recipient');
  });

  test('per-recipient cap across all senders, and per-user daily cap, return 429', async () => {
    const email = `cap-${tag}@test.local`;
    const id = await invite({ email });
    const hash = createHash('sha256').update(email).digest('hex');
    const byOthers = [1, 2, 3].map((i) => ({
      actor_id: stranger.id,
      idempotency_key: `invite:${crypto.randomUUID()}:${i}`,
      recipient_email: hash,
      entity_id: propertyId,
      is_invitation: true,
    }));
    expect((await admin.from('notify_share_deliveries').insert(byOthers)).error).toBeNull();
    const capped = await call({ inviteId: id }, await token(owner));
    expect(capped.status).toBe(429);

    const daily = await createUser('broker', `ns-day-${tag}`);
    const dailyProperty = await property(daily.id, `נכס יומי ${tag}`);
    const dailyInvite = await invite({ email: `day-${tag}@test.local`, property_id: dailyProperty, invited_by: daily.id });
    const earlier = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const rows = Array.from({ length: 50 }, (_, i) => ({
      actor_id: daily.id,
      idempotency_key: `invite:${crypto.randomUUID()}:${i}`,
      recipient_email: `seed-${i}`,
      entity_id: dailyProperty,
      is_invitation: true,
      created_at: earlier,
    }));
    expect((await admin.from('notify_share_deliveries').insert(rows)).error).toBeNull();
    const dayCapped = await call({ inviteId: dailyInvite }, await token(daily));
    expect(dayCapped.status).toBe(429);
    await admin.from('notify_share_deliveries').delete().eq('actor_id', daily.id);
  });

  test('parallel reservations cannot exceed the hourly cap', async () => {
    const racer = await createUser('broker', `ns-race-${tag}`);
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        admin.rpc('reserve_notify_share_delivery', {
          p_actor: racer.id,
          p_key: `invite:${crypto.randomUUID()}:${i}`,
          p_target_prefix: `invite:${crypto.randomUUID()}:`,
          p_recipient_hash: `race-${tag}-${i}`,
          p_entity: propertyId,
          p_is_invitation: true,
        }),
      ),
    );
    expect(results.every((r) => r.error === null)).toBe(true);
    expect(results.filter((r) => r.data === 'ok')).toHaveLength(20);
    expect(results.filter((r) => r.data === 'rate_limited')).toHaveLength(5);
    await admin.from('notify_share_deliveries').delete().eq('actor_id', racer.id);
  });

  test('clients cannot call the reservation function or keep two pending invites for one address', async () => {
    const { error: rpcError } = await owner.client.rpc('reserve_notify_share_delivery', {
      p_actor: owner.id,
      p_key: 'x',
      p_target_prefix: 'x',
      p_recipient_hash: 'x',
      p_entity: propertyId,
      p_is_invitation: true,
    });
    expect(rpcError).not.toBeNull();
    const { error: dupInvite } = await owner.client
      .from('pending_invites')
      .insert({ property_id: propertyId, invited_by: owner.id, email: `NEW-${tag}@test.local`, permission_level: 'view', status: 'pending' });
    expect(dupInvite?.code).toBe('23505');
  });

  test('share modal: invite is saved and the user is told honestly that no email went out', async ({ page }) => {
    const guest = `ui-${tag}@test.local`;
    await loginViaUi(page, owner.email);
    await page.goto(`/broker/properties/${propertyId}`);
    await page.getByRole('button', { name: 'שתף נכס' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('guest@email.com').fill(guest);
    await dialog.getByRole('button', { name: 'שלח הזמנה' }).click();
    await expect(dialog.getByText('ההזמנה נשמרה, אך המייל לא נשלח: שירות הדוא"ל אינו זמין כרגע')).toBeVisible();

    const { data: saved } = await admin.from('pending_invites').select('id, invited_by, status').eq('email', guest);
    expect(saved).toEqual([expect.objectContaining({ invited_by: owner.id, status: 'pending' })]);
    expect(await deliveries(owner.id)).not.toContainEqual(expect.objectContaining({ idempotency_key: expect.stringContaining(saved![0].id) }));
  });
});
