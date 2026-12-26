import { describe, expect, it } from 'vitest';
import { runLeaseImportAgreementAudit } from './leaseImportAgreementAudit';
import { syntheticProductionScenarioFields } from './leaseImportSelfAudit';
import { validateLeaseImportBeforePersist } from './leaseImportPreSaveValidation';

describe('validateLeaseImportBeforePersist', () => {
  it('blocks when material audit decisions are open', () => {
    const audit = runLeaseImportAgreementAudit({
      fields: syntheticProductionScenarioFields(),
      catalog: { previousLeaseEndYmd: '2027-06-01', newStartYmd: '2027-02-01' },
    });
    const result = validateLeaseImportBeforePersist({
      audit,
      reviewGate: { canContinue: true } as never,
      propertyId: 'p1',
      unitId: 'u1',
      tenantId: 't1',
      monthlyRent: 2000,
      startDate: '2027-02-01',
      operationRequiresPreviousLease: false,
      previousLeaseId: null,
      agreedEndApproved: false,
    });
    expect(result.ok).toBe(false);
    expect(result.checks.some((c) => c.id === 'material_audit' && !c.ok)).toBe(true);
  });
});