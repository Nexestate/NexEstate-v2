import { describe, expect, it } from 'vitest';
import { buildApplyPlan } from './leaseImportApplyPlan';

const base = {
  operationKind: 'new_lease' as const,
  tenant: { create: false, label: 'חברה בע״מ', approvedContactFields: [] },
  unit: { create: false, label: '3' },
  propertyLabel: 'בניין א',
  approvedLeaseChanges: 0,
  documentSaved: true,
};

describe('buildApplyPlan', () => {
  it('names the action and lists untouched records', () => {
    const plan = buildApplyPlan(base);
    expect(plan.buttonHe).toBe('שמירת טיוטת חוזה חדש');
    expect(plan.stepsHe).toEqual(['חוזה חדש בנכס בניין א']);
    expect(plan.untouchedHe).toContain('רשומת השוכר חברה בע״מ');
    expect(plan.untouchedHe).toContain('תשלומים, חיובים והיסטוריה כספית');
  });

  it('changes signature only when the planned writes change', () => {
    const a = buildApplyPlan(base).signature;
    expect(buildApplyPlan({ ...base, documentSaved: false }).signature).toBe(a);
    expect(
      buildApplyPlan({ ...base, tenant: { ...base.tenant, approvedContactFields: ['phone'] } }).signature,
    ).not.toBe(a);
  });

  it('states that the original document is not on the server', () => {
    expect(buildApplyPlan({ ...base, documentSaved: false }).untouchedHe).toContain('המסמך המקורי לא נשמר בשרת');
  });
});
