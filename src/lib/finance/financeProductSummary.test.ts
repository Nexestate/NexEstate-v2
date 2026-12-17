import { describe, expect, it, vi, afterEach } from 'vitest';

describe('financeProductSummary', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('marks ledger off without env flag', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_FINANCE_LEDGER', '');
    const { buildFinanceCapabilityRows, financeCapabilitiesHeadline } = await import('./financeProductSummary');
    const rows = buildFinanceCapabilityRows();
    expect(rows.find((r) => r.id === 'ledger')?.enabled).toBe(false);
    expect(financeCapabilitiesHeadline(rows)).toMatch(/1 מתוך 3/);
  });
});