import { describe, expect, it, vi, afterEach } from 'vitest';

describe('activateDueFutureLeasesOnServerIfPersistEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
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
