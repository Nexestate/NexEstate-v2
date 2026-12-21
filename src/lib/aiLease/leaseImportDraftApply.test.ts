import { describe, expect, it } from 'vitest';
import { mergeExtractionsFieldLevel } from './fieldLevelMerge';
import {
  applyFieldReviewDecisionToExtraction,
  applyFieldReviewBatchToExtraction,
  applyUserFieldValueToExtraction,
  sealExtractedFieldApproval,
} from './leaseImportDraftApply';
import type { AiLeaseExtraction } from './types';

const extraction = {
  fields: {
    start_date: { value: '2022-07-01', source_page: 2, confidence: 0.9 },
    monthly_rent: { value: 4000, source_page: 2, confidence: 0.85 },
  },
  tenant_hint: { company_number: '123456789', display_name: 'חברה לדוגמה' },
  document_meta: { title: 't' },
} as unknown as AiLeaseExtraction;

describe('leaseImportDraftApply', () => {
  it('seals approval on extraction so reparse keeps the approved value', () => {
    const sealed = sealExtractedFieldApproval(extraction, 'start_date', '01.07.2021');
    expect(sealed.fields.start_date?.value).toBe('2021-07-01');
    expect(sealed.fields.start_date?.value_kind).toBe('corrected');
    const fresh = {
      ...extraction,
      fields: { ...extraction.fields, start_date: { value: '2022-07-01', source_page: 2, confidence: 0.95 } },
    };
    const merged = mergeExtractionsFieldLevel(sealed, fresh, 'reparse').extraction;
    expect(merged.fields.start_date?.value).toBe('2021-07-01');
  });

  it('writes confirmed review decisions into extraction', () => {
    const next = applyFieldReviewDecisionToExtraction(extraction, 'tenant.company_number', {
      status: 'confirmed',
      value: '123456782',
      decidedAt: 1,
    });
    expect(next.tenant_hint.company_number).toBe('123456782');
  });

  it('batch apply merges multiple confirmed fields', () => {
    const next = applyFieldReviewBatchToExtraction(extraction, {
      monthly_rent: { status: 'confirmed', value: '4180', decidedAt: 1 },
    });
    expect(next.fields.monthly_rent?.value).toBe(4180);
  });

  it('applyUserFieldValue corrects tenant hint keys', () => {
    const next = applyUserFieldValueToExtraction(extraction, 'tenant.company_number', '123456782');
    expect(next.tenant_hint.company_number).toBe('123456782');
  });
});