import { describe, expect, it } from 'vitest';
import { resolveLeaseContradictionsFromDocument } from './leaseClauseResolver';
import { syntheticProductionScenarioFields } from './leaseImportSelfAudit';

const SYNTHETIC_TEXT = `
--- עמוד 1 ---
1.1 שטח נטו 90 מ"ר ושטחים משותפים 15%.
1.2 שטח ברוטו 100 מ"ר.
2.1 דמי השכירות
תעריף של 25 ש"ח למ"ר על שטח ברוטו של כ־ 100 מ"ר.
על אף האמור, יעמדו דמי השכירות על סך של 2,000 ש"ח לחודש + מע"מ.
`;

describe('leaseClauseResolver', () => {
  it('resolves agreed rent overriding rate×area when override clause exists', () => {
    const fields = syntheticProductionScenarioFields();
    const rows = resolveLeaseContradictionsFromDocument({ documentText: SYNTHETIC_TEXT, fields });
    const rent = rows.find((r) => r.contradictionId === 'rent_rate_area_vs_agreed');
    expect(rent?.resolved).toBe(true);
    expect(rent?.evidence).toBe('explicit_clause');
  });

  it('finds area clause context for net+shared vs gross', () => {
    const fields = syntheticProductionScenarioFields();
    const rows = resolveLeaseContradictionsFromDocument({ documentText: SYNTHETIC_TEXT, fields });
    const area = rows.find((r) => r.contradictionId === 'area_net_shared_gross_mismatch');
    expect(area?.resolved).toBe(true);
  });
});