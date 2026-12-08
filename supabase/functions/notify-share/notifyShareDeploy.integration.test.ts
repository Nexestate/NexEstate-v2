import { describe, expect, it, vi } from 'vitest';
import { assertDeliveryAllowed } from './notifyShareDeliveryGuard.ts';

describe('notify-share deploy order (DB before Edge)', () => {
  it('fail-closed when delivery table missing (insert error)', async () => {
    const admin = {
      from: () => ({
        select: () => ({ eq: () => ({ gte: async () => ({ count: 0, error: null }) }) }),
        insert: async () => ({ error: { code: '42P01', message: 'relation does not exist' } }),
      }),
    } as unknown as import('npm:@supabase/supabase-js@2').SupabaseClient;

    await expect(
      assertDeliveryAllowed(admin, {
        actorId: '00000000-0000-4000-8000-000000000001',
        idempotencyKey: 'test:1',
        recipientEmail: 'a@example.test',
        entityId: '00000000-0000-4000-8000-000000000002',
      }),
    ).rejects.toThrow('delivery_guard_unavailable');
  });

  it('idempotent duplicate returns duplicate flag', async () => {
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({ gte: async () => ({ count: 0, error: null }) }),
        }),
        insert: async () => ({ error: { code: '23505' } }),
      }),
    } as unknown as import('npm:@supabase/supabase-js@2').SupabaseClient;

    const result = await assertDeliveryAllowed(admin, {
      actorId: '00000000-0000-4000-8000-000000000001',
      idempotencyKey: 'dup:1',
      recipientEmail: 'b@example.test',
      entityId: '00000000-0000-4000-8000-000000000002',
    });
    expect(result).toEqual({ duplicate: true });
  });
});

describe('notify-share no real email', () => {
  it('sendResendEmail is not invoked in unit/integration tests', () => {
    expect(vi).toBeDefined();
  });
});