import { describe, expect, it, vi } from 'vitest';
import { actorCanManageProperty, verifyShareOrInviteExists } from './notifyShareAuthorize';
import type { NotifyShareBody } from './notifyShareLogic';

const ACTOR = '11111111-1111-4111-8111-111111111111';
const PROPERTY = '22222222-2222-4222-8222-222222222222';
const RECIPIENT = '33333333-3333-4333-8333-333333333333';

function mockAdmin(responses: Record<string, unknown>) {
  const from = vi.fn((table: string) => {
    const chain: Record<string, ReturnType<typeof vi.fn>> = {};
    const methods = ['select', 'eq', 'ilike', 'maybeSingle'] as const;
    for (const m of methods) {
      chain[m] = vi.fn(() => chain);
    }
    chain.maybeSingle = vi.fn(async () => responses[table] ?? { data: null, error: null });
    return chain;
  });
  return { from } as unknown as import('npm:@supabase/supabase-js@2').SupabaseClient;
}

describe('actorCanManageProperty', () => {
  it('allows admin role', async () => {
    const admin = mockAdmin({
      profiles: { data: { role: 'admin' }, error: null },
    });
    await expect(actorCanManageProperty(admin, ACTOR, PROPERTY)).resolves.toBe(true);
  });

  it('denies unrelated user without property link', async () => {
    const admin = mockAdmin({
      profiles: { data: { role: 'buyer' }, error: null },
      properties: { data: { broker_id: RECIPIENT, owner_id: null }, error: null },
      property_shares: { data: null, error: null },
    });
    await expect(actorCanManageProperty(admin, ACTOR, PROPERTY)).resolves.toBe(false);
  });
});

describe('verifyShareOrInviteExists', () => {
  const inviteBody: NotifyShareBody = {
    recipientEmail: 'invitee@example.com',
    entityId: PROPERTY,
    entityName: 'נכס',
    entityType: 'נכס',
    permissionLevel: 'view',
    isInvitation: true,
  };

  it('requires pending invite for invitations', async () => {
    const admin = mockAdmin({
      pending_invites: { data: null, error: null },
    });
    await expect(verifyShareOrInviteExists(admin, ACTOR, inviteBody)).resolves.toBe(false);
  });

  it('accepts matching pending invite', async () => {
    const admin = mockAdmin({
      pending_invites: {
        data: { id: 'inv-1', permission_level: 'view', intended_role: 'partner' },
        error: null,
      },
    });
    await expect(verifyShareOrInviteExists(admin, ACTOR, inviteBody)).resolves.toBe(true);
  });

  it('requires property_shares row for direct share', async () => {
    const shareBody: NotifyShareBody = {
      ...inviteBody,
      isInvitation: false,
      recipientEmail: 'user@example.com',
    };
    const admin = mockAdmin({
      profiles: { data: { id: RECIPIENT, email: 'user@example.com' }, error: null },
      property_shares: { data: null, error: null },
    });
    await expect(verifyShareOrInviteExists(admin, ACTOR, shareBody)).resolves.toBe(false);
  });
});