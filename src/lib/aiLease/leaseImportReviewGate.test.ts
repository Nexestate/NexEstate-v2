import { describe, expect, it } from 'vitest';
import { buildReviewGate } from './leaseImportReviewGate';
import type { WorkbenchFieldRow } from './leaseImportWorkbenchModel';

function row(overrides: Partial<WorkbenchFieldRow>): WorkbenchFieldRow {
  return {
    key: 'start_date',
    labelHe: 'תחילת שכירות',
    documentValue: '01/07/2021',
    systemValue: null,
    proposedValue: '01/07/2021',
    source: 'document',
    conflict: false,
    needsReview: false,
    critical: true,
    tier: 'A',
    displayValue: '01/07/2021',
    catalogSystemValue: null,
    hasDocumentValue: true,
    empty: false,
    ...overrides,
  } as WorkbenchFieldRow;
}

const missingEnd = row({
  key: 'end_date',
  labelHe: 'סיום שכירות',
  documentValue: '—',
  displayValue: '—',
  hasDocumentValue: false,
  empty: true,
  source: 'missing',
});

describe('buildReviewGate', () => {
  it('passes reliable values without a click per field', () => {
    const gate = buildReviewGate({ rows: [row({})], review: {} });
    expect(gate.canContinue).toBe(true);
    expect(gate.counts.identified).toBe(1);
    expect(gate.counts.approved).toBe(0);
  });

  it('blocks on a missing required value and names it', () => {
    const gate = buildReviewGate({ rows: [row({}), missingEnd], review: {} });
    expect(gate.canContinue).toBe(false);
    expect(gate.blockers.map((b) => b.labelHe)).toEqual(['סיום שכירות']);
    expect(gate.blockReasonHe).toContain('נתון נדרש אחד');
    expect(gate.counts.missingRequired).toBe(1);
  });

  it('"not in the contract" resolves a missing field that is not hard-required', () => {
    const gate = buildReviewGate({
      rows: [missingEnd],
      review: { end_date: { status: 'not_in_contract', decidedAt: 1 } },
    });
    expect(gate.canContinue).toBe(true);
    expect(gate.approvedKeys).toEqual(['end_date']);
  });

  it('never offers "not in the contract" for start date or rent', () => {
    const gate = buildReviewGate({
      rows: [row({ empty: true, hasDocumentValue: false, documentValue: '—', displayValue: '—' })],
      review: {},
    });
    expect(gate.blockers[0]?.allowNotInContract).toBe(false);
  });

  it('turns a scan conflict into a blocking choice even for a non-critical field', () => {
    const gate = buildReviewGate({
      rows: [row({ key: 'cadastral_gush', labelHe: 'מספר גוש', critical: false, documentValue: '19159', displayValue: '19159', alternateValues: ['19158'] })],
      review: {},
    });
    expect(gate.blockers[0]?.kind).toBe('conflict');
    expect(gate.blockers[0]?.alternateValues).toEqual(['19158']);
  });

  it('requires confirmation of a computed critical value', () => {
    const gate = buildReviewGate({ rows: [row({ key: 'monthly_rent', source: 'inferred' })], review: {} });
    expect(gate.blockers[0]?.kind).toBe('confirm');
  });

  it('voids a confirmation when the value later changes', () => {
    const r = row({ key: 'monthly_rent', source: 'inferred', displayValue: '4,180' });
    const review = { monthly_rent: { status: 'confirmed' as const, value: '4,180', decidedAt: 1 } };
    expect(buildReviewGate({ rows: [r], review }).canContinue).toBe(true);
    expect(buildReviewGate({ rows: [{ ...r, displayValue: '5,000' }], review }).canContinue).toBe(false);
  });

  it('counts pending existing-lease decisions as blockers', () => {
    const gate = buildReviewGate({ rows: [], review: {}, existingLeasePending: [{ key: 'monthly_rent', labelHe: 'דמי שכירות' }] });
    expect(gate.canContinue).toBe(false);
    expect(gate.blockers[0]?.kind).toBe('existing_lease');
  });
});
