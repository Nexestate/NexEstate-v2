import { describe, expect, it } from 'vitest';
import { measureSyntheticAccuracy } from './measureSyntheticAccuracy';
import {
  HELD_OUT_DENSE_OPTIONS,
  HELD_OUT_MULTIPAGE_ENGLISH,
  HELD_OUT_MULTIPAGE_HEBREW,
  HELD_OUT_PARTY_ROLES,
} from '../fixtures/heldOutLeaseMatrix';

const HELD_OUT_CASES = [
  {
    name: 'heldout-multipage-hebrew',
    text: HELD_OUT_MULTIPAGE_HEBREW,
    expectedKind: 'lease' as const,
    expected: [
      { key: 'tenant_hint.display_name', value: 'נועה דוגמה', presentInDocument: true, critical: true },
      { key: 'tenant_hint.id_number', value: '111111118', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'אבי דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-04-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-03-31', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 5600, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '3', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'heldout-multipage-english',
    text: HELD_OUT_MULTIPAGE_ENGLISH,
    expectedKind: 'lease' as const,
    expected: [
      { key: 'tenant_hint.display_name', value: 'South Example Ltd', presentInDocument: true, critical: true },
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'North Sample Ltd', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-02-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2028-01-31', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 7300, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '4', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'heldout-party-roles',
    text: HELD_OUT_PARTY_ROLES,
    expectedKind: 'lease' as const,
    expected: [
      { key: 'tenant_hint.display_name', value: 'מסחר דוגמה בע"מ', presentInDocument: true, critical: true },
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'נכסי דוגמה בע"מ', presentInDocument: true },
      { key: 'tenant_hint.contact_name', value: 'רונית דוגמה', presentInDocument: true },
      { key: 'tenant_hint.signatory_name', value: 'אלון דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-05-15', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2029-05-14', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 9800, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '9', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'heldout-dense-options',
    text: HELD_OUT_DENSE_OPTIONS,
    expectedKind: 'lease' as const,
    expected: [
      { key: 'tenant_hint.display_name', value: 'דנה דוגמה', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'יוסי דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-06-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-05-31', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4900, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '5', presentInDocument: true, critical: true },
    ],
  },
];

describe('held-out lease extraction matrix', () => {
  it('scores documents that were not used to develop extraction rules', () => {
    const report = measureSyntheticAccuracy(HELD_OUT_CASES);
    const failures = report.documents
      .filter((row) => row.missing.length || row.wrongValues.length || row.invented.length)
      .map(
        (row) =>
          `${row.name}: wrong=${row.wrongValues.join(',') || '-'} missing=${row.missing.join(',') || '-'} invented=${row.invented.join(',') || '-'}`,
      );
    expect(report.documentCount).toBe(4);
    expect(report.accuracy, failures.join(' | ')).toBeGreaterThanOrEqual(0.7);
  });
});
