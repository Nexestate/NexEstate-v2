import { describe, expect, it } from 'vitest';
import { runLeaseImportAgreementAudit } from './leaseImportAgreementAudit';
import { syntheticProductionScenarioFields } from './leaseImportSelfAudit';

const SYNTHETIC_TEXT = `
--- עמוד 1 ---
2.1 דמי השכירות
תעריף של 25 ש"ח למ"ר על שטח ברוטו של 100 מ"ר.
על אף האמור, יעמדו דמי השכירות על סך של 2,000 ש"ח לחודש.
1.1 שטח נטו 90 מ"ר. שטח ברוטו 100 מ"ר. שטחים משותפים 15%.
`;

describe('runLeaseImportAgreementAudit', () => {
  it('moves resolvable rent contradiction to verified when document explains override', () => {
    const audit = runLeaseImportAgreementAudit({
      fields: syntheticProductionScenarioFields(),
      documentText: SYNTHETIC_TEXT,
      catalog: { previousLeaseEndYmd: '2027-06-01', newStartYmd: '2027-02-01' },
    });
    expect(audit.decisions.some((d) => d.id === 'rent_rate_area_vs_agreed')).toBe(false);
    expect(audit.verified.some((v) => v.id === 'resolved_rent_rate_area_vs_agreed')).toBe(true);
    expect(audit.decisions.some((d) => d.id === 'lease_overlap')).toBe(true);
    expect(audit.hasBlockingMaterial).toBe(true);
  });
});