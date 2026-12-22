import { describe, expect, it } from 'vitest';
import { COMMERCIAL_HEBREW_LEASE_SNIPPET } from '../fixtures/commercialHebrewLeaseSnippet';
import {
  SYNTHETIC_ANNEX_RENT_CHANGE,
  SYNTHETIC_ENGLISH_COMMERCIAL,
  SYNTHETIC_MISSING_RENT,
  SYNTHETIC_RESIDENTIAL_HEBREW,
  SYNTHETIC_VAT_NOT_CHARGED,
} from '../fixtures/syntheticLeaseMatrix';
import { runLeaseDocumentIntelligence } from '../documentIntelligence';
import { evaluateExtraction, type ExpectedField } from './evaluateExtraction';

function known(value: string | null | undefined): string | null {
  if (!value || value === 'לא זוהה שם שוכר') return null;
  return value;
}

function actualFrom(
  extraction: ReturnType<typeof runLeaseDocumentIntelligence>['extraction'],
  expected: ExpectedField[],
) {
  const all = [
    { key: 'tenant_hint.display_name', value: known(extraction.tenant_hint.display_name) },
    { key: 'tenant_hint.company_number', value: extraction.tenant_hint.company_number ?? null },
    { key: 'tenant_hint.id_number', value: extraction.tenant_hint.id_number ?? null },
    { key: 'fields.landlord_name', value: extraction.fields.landlord_name?.value ?? null },
    { key: 'fields.landlord_company_number', value: extraction.fields.landlord_company_number?.value ?? null },
    { key: 'fields.start_date', value: extraction.fields.start_date?.value ?? null },
    { key: 'fields.end_date', value: extraction.fields.end_date?.value ?? null },
    { key: 'fields.monthly_rent', value: extraction.fields.monthly_rent?.value ?? null },
    { key: 'fields.unit_number', value: extraction.fields.unit_number?.value ?? null },
    { key: 'fields.annex_effective_date', value: extraction.fields.annex_effective_date?.value ?? null },
  ];
  const keys = new Set(expected.map((row) => row.key));
  return all.filter((row) => keys.has(row.key));
}

const CASES: Array<{ name: string; text: string; expected: ExpectedField[] }> = [
  {
    name: 'residential-hebrew',
    text: SYNTHETIC_RESIDENTIAL_HEBREW,
    expected: [
      { key: 'tenant_hint.display_name', value: 'דנה דוגמה', presentInDocument: true, critical: true },
      { key: 'tenant_hint.id_number', value: '111111118', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'יוסי דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-03-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-02-28', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4200, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '7', presentInDocument: true, critical: true },
      { key: 'tenant_hint.company_number', value: null, presentInDocument: false, critical: true },
    ],
  },
  {
    name: 'vat-not-charged',
    text: SYNTHETIC_VAT_NOT_CHARGED,
    expected: [
      { key: 'tenant_hint.display_name', value: 'עמותת דוגמה', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 3000, presentInDocument: true, critical: true },
      { key: 'fields.start_date', value: '2026-01-15', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-01-14', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'annex-rent-change',
    text: SYNTHETIC_ANNEX_RENT_CHANGE,
    expected: [
      { key: 'fields.monthly_rent', value: 5100, presentInDocument: true, critical: true },
      { key: 'fields.annex_effective_date', value: '2026-06-01', presentInDocument: true },
      { key: 'tenant_hint.display_name', value: null, presentInDocument: false, critical: true },
    ],
  },
  {
    name: 'english-commercial',
    text: SYNTHETIC_ENGLISH_COMMERCIAL,
    expected: [
      { key: 'tenant_hint.display_name', value: 'Example Tenant Ltd', presentInDocument: true, critical: true },
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'Sample Holdings Ltd', presentInDocument: true },
      { key: 'fields.landlord_company_number', value: '512345678', presentInDocument: true },
      { key: 'fields.start_date', value: '2021-07-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2026-06-30', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4180, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '12', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'missing-rent',
    text: SYNTHETIC_MISSING_RENT,
    expected: [
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: null, presentInDocument: false, critical: true },
      { key: 'fields.start_date', value: '2026-01-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2026-12-31', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'commercial-hebrew-parties',
    text: COMMERCIAL_HEBREW_LEASE_SNIPPET,
    expected: [
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_company_number', value: '512345678', presentInDocument: true },
      { key: 'fields.start_date', value: '2021-07-01', presentInDocument: true, critical: true },
    ],
  },
];

describe('synthetic lease accuracy matrix', () => {
  it('scores present fields and never invents a missing critical rent or tenant', () => {
    let scored = 0;
    let correct = 0;
    const failures: string[] = [];
    const started = Date.now();

    for (const row of CASES) {
      const { extraction } = runLeaseDocumentIntelligence({
        fileName: `${row.name}.pdf`,
        text: row.text,
        pageCount: 1,
      });
      const evaluation = evaluateExtraction(row.expected, actualFrom(extraction, row.expected));
      scored += evaluation.scored;
      correct += evaluation.correct;
      if (evaluation.wrongValues.length || evaluation.missing.length || evaluation.invented.length) {
        failures.push(
          `${row.name}: wrong=${evaluation.wrongValues.join(',') || '-'} missing=${evaluation.missing.join(',') || '-'} invented=${evaluation.invented.join(',') || '-'}`,
        );
      }
    }

    const elapsedMs = Date.now() - started;
    const accuracy = scored === 0 ? 0 : correct / scored;
    // Recorded for the round report; the live parser is not yet claimed at 95%.
    expect(elapsedMs).toBeLessThan(2000);
    expect(accuracy, failures.join(' | ')).toBeGreaterThanOrEqual(0.95);
    expect(failures).toEqual([]);
  });
});
