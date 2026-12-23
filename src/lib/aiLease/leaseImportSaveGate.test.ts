import { describe, expect, it } from 'vitest';
import { buildLeaseImportSaveGate } from './leaseImportSaveGate';

describe('lease import save gate', () => {
  it('keeps business save available when document storage failed', () => {
    const gate = buildLeaseImportSaveGate({
      operationKind: 'new_lease',
      storageStatus: 'failed',
      storageMessageHe: 'לא הצלחנו לשמור את המסמך בשרת.',
      hasApplyPlan: true,
      persistEnabled: false,
    });
    expect(gate.canSaveBusiness).toBe(true);
    expect(gate.canRetryDocument).toBe(true);
    expect(gate.businessButtonHe).toBe('יצירת חוזה עסקי חדש');
    expect(gate.blockedReasonHe).toMatch(/מסמך/);
    expect(gate.nextActionHe).toMatch(/נסו שוב/);
    expect(gate.productionWriteHe).toMatch(/פרודקשן/);
  });

  it('separates replacement and future actions', () => {
    expect(
      buildLeaseImportSaveGate({
        operationKind: 'tenant_replacement',
        storageStatus: 'saved',
        hasApplyPlan: true,
      }).businessAction,
    ).toBe('tenant_replacement');
    expect(
      buildLeaseImportSaveGate({
        operationKind: 'future_lease',
        storageStatus: 'local_only',
        hasApplyPlan: true,
      }).businessButtonHe,
    ).toBe('תזמון חוזה עתידי');
  });
});
