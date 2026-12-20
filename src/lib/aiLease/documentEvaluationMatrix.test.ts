import { describe, expect, it } from 'vitest';
import { evaluateExtractionAgainstExpected } from './documentEvaluationMatrix';
import type { AiLeaseExtraction } from './types';

function minimalExtraction(overrides: Partial<AiLeaseExtraction> = {}): AiLeaseExtraction {
  return {
    synthetic: true,
    fixture_id: 'test',
    document_meta: { title: 't', language: 'he', page_count: 1, stand_in_file: '' },
    tenant_hint: { display_name: 'חברה א' },
    fields: {
      monthly_rent: { value: 10000, currency: 'ILS', source_page: 1, confidence: 0.9 },
      start_date: { value: '2026-01-01', source_page: 1, confidence: 0.9 },
    },
    ...overrides,
  };
}

describe('evaluateExtractionAgainstExpected', () => {
  it('separates missing from match', () => {
    const m = evaluateExtractionAgainstExpected('commercial_standard', minimalExtraction(), {
      monthly_rent: 10000,
      start_date: '2026-01-01',
      tenant_hint: 'חברה א',
      property_address: 'תל אביב',
    });
    expect(m.fieldAccuracyPercent).toBeGreaterThan(0);
    expect(m.fields.find((f) => f.field === 'property_address')?.status).toBe('missing');
  });
});