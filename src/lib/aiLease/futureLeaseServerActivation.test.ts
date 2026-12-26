import { describe, expect, it, vi, afterEach } from 'vitest';
import { activateDueFutureLeases } from './futureLeaseActivation';

describe('activateDueFutureLeasesOnServerIfPersistEnabled', () => {
  it('requires explicit server confirmation before reporting cancellation', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.doMock('../productCapabilities', () => ({ isAiLeasePersistToDatabaseEnabled: () => true }));
    vi.doMock('../services/serviceHelpers', () => ({ isDemoMode: () => false, requireSupabase: () => ({ rpc }) }));
    const { cancelFutureLeaseOnServerIfPersistEnabled: cancel } = await import('./futureLeaseServerActivation');
    const input = { leaseId: 'future', approved: true, reason: 'test' };
    expect((await cancel(input)).saved).toBe(false);
    rpc.mockResolvedValue({ data: { ok: true, replayed: true }, error: null });
    expect((await cancel(input)).saved).toBe(true);
  });
  afterEach(() => {
    vi.doUnmock('../services/serviceHelpers');
    vi.doUnmock('../productCapabilities');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('shares one batch per account and never retries a denied batch as individual writes', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { code: '42501', message: 'denied' } });
    vi.doMock('../productCapabilities', () => ({ isAiLeasePersistToDatabaseEnabled: () => true }));
    vi.doMock('../services/serviceHelpers', () => ({
      isDemoMode: () => false, requireSupabase: () => ({ rpc }), isMissingRpc: () => false,
    }));
    const { activateDueFutureLeasesOnServerIfPersistEnabled: activate } = await import('./futureLeaseServerActivation');
    const results = await Promise.all([activate('a'), activate('a'), activate('b')]);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(results.every((result) => result.blockedReasonHe && !result.activatedLeaseIds.length)).toBe(true);
  });

  it('blocks expired leases and preserves history on replay', () => {
    const lease = {
      id: 'future', tenant_id: 'tenant', unit_id: 'unit', version: 1, status: 'future' as const,
      start_date: '2026-12-01', end_date: '2026-12-25',
    };
    const state = { tenants: [], units: [{ id: 'unit', unit_number: '1' }], leases: [lease], history: [], appliedKeys: [] };
    expect(activateDueFutureLeases(state, { today: '2026-12-26' }).blocked[0].code).toBe('already_ended');
    const result = activateDueFutureLeases(state, { today: '2026-12-25' });
    expect(result.activatedLeaseIds).toEqual(['future']);
    expect(activateDueFutureLeases(result.state, { today: '2026-12-25' }).state.history).toHaveLength(1);
  });

  it('reports each activated lease once and preserves blocked reasons', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { ok: true, activated: ['a', 'a'], blocked: [{ error: 'unit conflict' }] }, error: null,
    });
    vi.doMock('../productCapabilities', () => ({ isAiLeasePersistToDatabaseEnabled: () => true }));
    vi.doMock('../services/serviceHelpers', () => ({ isDemoMode: () => false, requireSupabase: () => ({ rpc }) }));
    const { activateDueFutureLeasesOnServerIfPersistEnabled: activate } = await import('./futureLeaseServerActivation');
    expect(await activate('a')).toMatchObject({ activatedLeaseIds: ['a'], blockedReasonHe: 'unit conflict' });
    expect(rpc).toHaveBeenCalledWith('activate_due_future_leases_batch', { p_approved: true });
  });

  it('does not write while persist is off', async () => {
    vi.stubEnv('VITE_ENABLE_AI_LEASE_PERSIST', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    const { activateDueFutureLeasesOnServerIfPersistEnabled } = await import('./futureLeaseServerActivation');
    const result = await activateDueFutureLeasesOnServerIfPersistEnabled('user-1');
    expect(result.attempted).toBe(false);
    expect(result.activatedLeaseIds).toEqual([]);
  });
});
