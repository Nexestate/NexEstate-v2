import { describe, expect, it } from 'vitest';
import { fieldReviewAfterFieldEdit } from './leaseImportReviewInvalidation';

describe('fieldReviewAfterFieldEdit', () => {
  it('clears confirmation on the edited field and rent dependents', () => {
    const prev = {
      monthly_rent: { status: 'confirmed' as const, value: '2,000', decidedAt: 1 },
      annual_rent: { status: 'confirmed' as const, value: '24,000', decidedAt: 1 },
      deposit: { status: 'confirmed' as const, value: '5,000', decidedAt: 1 },
    };
    const next = fieldReviewAfterFieldEdit(prev, 'monthly_rent');
    expect(next.monthly_rent).toBeUndefined();
    expect(next.annual_rent).toBeUndefined();
    expect(next.deposit).toBeDefined();
  });
});