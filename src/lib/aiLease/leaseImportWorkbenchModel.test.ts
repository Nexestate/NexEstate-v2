import { describe, expect, it } from 'vitest';
import {
  classifyFieldTier,
  computeWorkbenchStats,
  rowVisibleInMode,
} from './leaseImportWorkbenchModel';
import type { LeaseImportReviewRow } from './leaseImportReviewModel';

function row(overrides: Partial<LeaseImportReviewRow>): LeaseImportReviewRow {
  return {
    key: 'monthly_rent',
    labelHe: 'דמי שכירות',
    documentValue: '1000',
    systemValue: null,
    proposedValue: '',
    source: 'document',
    critical: true,
    needsReview: false,
    conflict: false,
    ...overrides,
  };
}

describe('leaseImportWorkbenchModel', () => {
  it('classifies tiers for document vs system vs empty optional', () => {
    expect(classifyFieldTier(row({ documentValue: 'x' }), null)).toBe('A');
    expect(classifyFieldTier(row({ documentValue: '—', systemValue: null }), 'מערכת')).toBe('B');
    expect(classifyFieldTier(row({ documentValue: '—', critical: false }), null)).toBe('D');
    expect(classifyFieldTier(row({ conflict: true }), null)).toBe('C');
  });

  it('hides empty optional fields in focus mode', () => {
    const optional = row({ key: 'parking_notes', labelHe: 'חניה', critical: false, documentValue: '—' });
    const tier = classifyFieldTier(optional, null);
    const wb = { ...optional, tier, displayValue: '—', catalogSystemValue: null, hasDocumentValue: false, empty: true };
    expect(rowVisibleInMode(wb, 'focus')).toBe(false);
    expect(rowVisibleInMode(wb, 'advanced')).toBe(true);
  });

  it('computes stats from review rows', () => {
    const wbRows = [
      { ...row({ documentValue: '1' }), tier: 'A' as const, displayValue: '1', catalogSystemValue: null, hasDocumentValue: true, empty: false },
      { ...row({ documentValue: '—', critical: false }), tier: 'D' as const, displayValue: '—', catalogSystemValue: null, hasDocumentValue: false, empty: true },
    ];
    const stats = computeWorkbenchStats(wbRows, 'focus');
    expect(stats.identifiedFromDocument).toBe(1);
    expect(stats.optionalEmptyHidden).toBe(1);
  });
});