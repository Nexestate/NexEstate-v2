import { describe, expect, it, vi, afterEach } from 'vitest';

describe('productCapabilities flags', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('enables tenant modules only on literal true', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_QA_DEMO', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://ynpdtbgmbunntckqmcaf.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJ-test-anon-not-demo-key');
    vi.stubEnv('VITE_ENABLE_TENANT_MESSAGING', 'true');
    vi.stubEnv('VITE_ENABLE_TENANT_CARD_SHARE', 'TRUE');
    vi.stubEnv('VITE_ENABLE_TENANT_DOCUMENTS', '1');
    vi.stubEnv('VITE_ENABLE_TENANT_PORTAL', 'true');
    const mod = await import('./productCapabilities');
    expect(mod.isTenantPortalEnabled()).toBe(true);
    expect(mod.isTenantMessagingProductEnabled()).toBe(true);
    expect(mod.isTenantSecureShareEnabled()).toBe(false);
    expect(mod.isTenantDocumentsVaultEnabled()).toBe(false);
    expect(mod.isTenantOutboundEmailUiEnabled()).toBe(false);
  });

  it('finance stays off without ledger flag', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_FINANCE_LEDGER', 'false');
    const { isFinanceLedgerEnabled } = await import('./productCapabilities');
    expect(isFinanceLedgerEnabled()).toBe(false);
  });

  it('allows read-only ledger views without the write flag', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_QA_DEMO', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://ynpdtbgmbunntckqmcaf.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJ-test-anon-not-demo-key');
    vi.stubEnv('VITE_ENABLE_FINANCE_LEDGER', 'false');
    const mod = await import('./productCapabilities');
    expect(mod.isFinanceLedgerEnabled()).toBe(false);
    expect(mod.isFinanceLedgerReadEnabled()).toBe(true);
  });
});