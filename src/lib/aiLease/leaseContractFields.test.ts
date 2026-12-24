import { describe, expect, it } from 'vitest';
import { extractLeaseContractTerms, leaseContractTermsToDbPatch } from './leaseContractFields';
import type { AiLeaseExtraction } from './types';

function extraction(fields: AiLeaseExtraction['fields']): AiLeaseExtraction {
  return {
    fields,
    tenant_hint: { display_name: 'שוכר' },
    fixture_id: 'test',
    synthetic: true,
    document_meta: { title: 'חוזה', language: 'he', page_count: 1, stand_in_file: 'test.pdf' },
  } as AiLeaseExtraction;
}

describe('lease contract fields', () => {
  it('maps guarantees, indexation, schedule and areas without inventing missing values', () => {
    const terms = extractLeaseContractTerms(
      extraction({
        deposit: { value: 8000, currency: 'ILS', source_page: 1, confidence: 0.9 },
        guarantee_amount: { value: 12000, currency: 'ILS', source_page: 2, confidence: 0.8 },
        indexation: { value: { type: 'cpi', frequency_months: 12, notes: 'מדד ידוע' }, source_page: 2, confidence: 0.8 },
        payment_frequency: { value: 'monthly', source_page: 1, confidence: 0.9 },
        rent_schedule: { value: '1 לחודש', source_page: 1, confidence: 0.7 },
        renewal_options: { value: '12 חודשים', source_page: 3, confidence: 0.7 },
        notice_period_days: { value: 90, source_page: 3, confidence: 0.7 },
        net_area_sqm: { value: 80, source_page: 1, confidence: 0.8 },
        shared_area_sqm: { value: 12, source_page: 1, confidence: 0.8 },
        rent_per_sqm: { value: 95, currency: 'ILS', source_page: 1, confidence: 0.8 },
        special_terms: { value: 'איסור שימוש חורג', source_page: 4, confidence: 0.6 },
        addenda_notes: { value: 'נספח חניה', source_page: 5, confidence: 0.6 },
        utilities_notes: { value: 'ארנונה על השוכר', source_page: 4, confidence: 0.6 },
      }),
    );
    expect(terms.security_deposit_amount).toBe(8000);
    expect(terms.guarantee_amount).toBe(12000);
    expect(terms.index_linked).toBe(true);
    expect(terms.payment_frequency).toBe('monthly');
    expect(terms.notice_period_days).toBe(90);
    expect(terms.shared_area_sqm).toBe(12);
    expect(terms.special_terms).toMatch(/שימוש/);
    const patch = leaseContractTermsToDbPatch(terms);
    expect(patch.payment_frequency).toBe('monthly');
    expect(patch.notice_period_days).toBe(90);
    expect((patch.terms as { addenda_notes: string }).addenda_notes).toBe('נספח חניה');
  });

  it('does not invent values that were not extracted', () => {
    const terms = extractLeaseContractTerms(extraction({}));
    expect(terms.guarantee_amount).toBeNull();
    expect(terms.payment_frequency).toBeNull();
    expect(leaseContractTermsToDbPatch(terms).terms).toBeUndefined();
  });
});
