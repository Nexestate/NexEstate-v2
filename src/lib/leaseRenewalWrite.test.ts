import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

describe('isLeaseRenewalWriteEnabled', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is disabled in production builds unless explicitly opted in', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_QA_DEMO', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://ynpdtbgmbunntckqmcaf.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJ-test-anon-not-demo-key');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', '');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(false);
  });

  it('does not enable on truthy env values other than literal true', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_QA_DEMO', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://ynpdtbgmbunntckqmcaf.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJ-test-anon-not-demo-key');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', '1');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(false);
  });

  it('enables only when VITE_ENABLE_LEASE_RENEWAL is exactly true', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', 'true');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(true);
  });
});

describe('isRenewalFinanceCombinedAllowed', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  it('blocks finance+renewal unless atomic flag is set', async () => {
    vi.stubEnv('VITE_ENABLE_FINANCE_LEDGER', 'true');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL_ATOMIC', '');
    vi.stubEnv('VITE_QA_DEMO', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54421');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'local-test-anon-key');
    const { isRenewalFinanceCombinedAllowed } = await import('./leaseRenewalWrite');
    expect(isRenewalFinanceCombinedAllowed()).toBe(false);
  });

  it('allows when atomic flag is true', async () => {
    vi.stubEnv('VITE_ENABLE_FINANCE_LEDGER', 'true');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL_ATOMIC', 'true');
    vi.stubEnv('VITE_QA_DEMO', '');
    const { isRenewalFinanceCombinedAllowed } = await import('./leaseRenewalWrite');
    expect(isRenewalFinanceCombinedAllowed()).toBe(true);
  });
});