import { describe, expect, it } from 'vitest';
import { runLeaseImportSelfAudit, syntheticProductionScenarioFields } from './leaseImportSelfAudit';

describe('lease import self audit', () => {
  it('matches the known production math scenario', () => {
    const fields = syntheticProductionScenarioFields();
    const audit = runLeaseImportSelfAudit({
      fields,
      catalog: {
        unitAreaSqm: 100,
        previousLeaseEndYmd: '2027-06-01',
        newStartYmd: '2027-02-01',
      },
    });

    expect(audit.verified.some((r) => r.id === 'rent_monthly_annual')).toBe(true);
    expect(audit.decisions.some((r) => r.id === 'rent_rate_area_vs_agreed')).toBe(true);
    expect(audit.decisions.some((r) => r.id === 'area_net_shared_gross_mismatch')).toBe(true);
    expect(audit.decisions.some((r) => r.id === 'lease_overlap')).toBe(true);
    expect(audit.review.some((r) => r.id === 'catalog_unit_area')).toBe(false);
  });

  it('detects catalog area mismatch when net differs from master', () => {
    const fields = syntheticProductionScenarioFields();
    const audit = runLeaseImportSelfAudit({
      fields,
      catalog: { unitAreaSqm: 95 },
    });
    expect(audit.review.some((r) => r.id === 'catalog_unit_area')).toBe(true);
  });
});