import { describe, expect, it, vi } from 'vitest';
import { resolveNotifyTarget } from './notifyShareAuthorize';

const ACTOR = '11111111-1111-4111-8111-111111111111';
const OTHER = '44444444-4444-4444-8444-444444444444';
const PROPERTY = '22222222-2222-4222-8222-222222222222';
const INVITE = '33333333-3333-4333-8333-333333333333';

function mockAdmin(rows: Record<string, unknown>) {
  const from = vi.fn((table: string) => {
    const chain: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const m of ['select', 'eq']) chain[m] = vi.fn(() => chain);
    chain.maybeSingle = vi.fn(async () => ({ data: rows[table] ?? null, error: null }));
    return chain;
  });
  return { from } as unknown as import('npm:@supabase/supabase-js@2').SupabaseClient;
}

const invite = (overrides: Record<string, unknown> = {}) => ({
  property_id: PROPERTY,
  email: 'Invitee@Example.com',
  invited_by: ACTOR,
  permission_level: 'view',
  status: 'pending',
  expires_at: null,
  ...overrides,
});

describe('resolveNotifyTarget (invite)', () => {
  it('derives the recipient from the invite the owner created', async () => {
    const admin = mockAdmin({ pending_invites: invite(), properties: { broker_id: ACTOR, owner_id: ACTOR } });
    await expect(resolveNotifyTarget(admin, ACTOR, { kind: 'invite', id: INVITE })).resolves.toMatchObject({
      ok: true,
      target: { recipientEmail: 'invitee@example.com', propertyId: PROPERTY, isInvitation: true },
    });
  });

  it('rejects another user’s invite, a cancelled or expired invite, and an inviter who lost control', async () => {
    const owned = { properties: { broker_id: ACTOR, owner_id: ACTOR } };
    await expect(
      resolveNotifyTarget(mockAdmin({ ...owned, pending_invites: invite({ invited_by: OTHER }) }), ACTOR, { kind: 'invite', id: INVITE }),
    ).resolves.toMatchObject({ ok: false, status: 403 });
    await expect(
      resolveNotifyTarget(mockAdmin({ ...owned, pending_invites: invite({ status: 'cancelled' }) }), ACTOR, { kind: 'invite', id: INVITE }),
    ).resolves.toMatchObject({ ok: false, status: 409 });
    await expect(
      resolveNotifyTarget(mockAdmin({ ...owned, pending_invites: invite({ expires_at: '2000-01-01T00:00:00Z' }) }), ACTOR, { kind: 'invite', id: INVITE }),
    ).resolves.toMatchObject({ ok: false, status: 409 });
    await expect(
      resolveNotifyTarget(
        mockAdmin({ pending_invites: invite(), properties: { broker_id: OTHER, owner_id: OTHER }, property_shares: { permission_level: 'edit', expires_at: null } }),
        ACTOR,
        { kind: 'invite', id: INVITE },
      ),
    ).resolves.toMatchObject({ ok: false, status: 403 });
    await expect(resolveNotifyTarget(mockAdmin({}), ACTOR, { kind: 'invite', id: INVITE })).resolves.toMatchObject({
      ok: false,
      status: 403,
    });
  });
});
