import { COMMERCIAL_HEBREW_LEASE_SNIPPET } from '../fixtures/commercialHebrewLeaseSnippet';
import {
  SYNTHETIC_ANNEX_RENT_CHANGE,
  SYNTHETIC_COMMERCIAL_FULL,
  SYNTHETIC_ENGLISH_COMMERCIAL,
  SYNTHETIC_EXTENSION,
  SYNTHETIC_LOW_QUALITY_HEBREW,
  SYNTHETIC_MISSING_RENT,
  SYNTHETIC_RESIDENTIAL_HEBREW,
  SYNTHETIC_VAT_NOT_CHARGED,
} from '../fixtures/syntheticLeaseMatrix';
import { runLeaseDocumentIntelligence } from '../documentIntelligence';
import { detectLeaseDocumentKind } from '../detectLeaseDocumentKind';
import { evaluateExtraction, type ExpectedField } from './evaluateExtraction';

function known(value: string | null | undefined): string | null {
  if (!value || value === 'לא זוהה שם שוכר') return null;
  return value;
}

type CaseRow = {
  name: string;
  text: string;
  expected: ExpectedField[];
  expectedKind?: 'lease' | 'annex' | 'extension';
};

export const SYNTHETIC_ACCURACY_CASES: CaseRow[] = [
  {
    name: 'residential-hebrew',
    text: SYNTHETIC_RESIDENTIAL_HEBREW,
    expectedKind: 'lease',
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
    expectedKind: 'lease',
    expected: [
      { key: 'tenant_hint.display_name', value: 'עמותת דוגמה', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 3000, presentInDocument: true, critical: true },
      { key: 'fields.start_date', value: '2026-01-15', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-01-14', presentInDocument: true, critical: true },
      { key: 'fields.vat_display', value: 'מע״מ לא חל', presentInDocument: true },
    ],
  },
  {
    name: 'annex-rent-change',
    text: SYNTHETIC_ANNEX_RENT_CHANGE,
    expectedKind: 'annex',
    expected: [
      { key: 'fields.monthly_rent', value: 5100, presentInDocument: true, critical: true },
      { key: 'fields.annex_effective_date', value: '2026-06-01', presentInDocument: true },
      { key: 'tenant_hint.display_name', value: null, presentInDocument: false, critical: true },
    ],
  },
  {
    name: 'english-commercial',
    text: SYNTHETIC_ENGLISH_COMMERCIAL,
    expectedKind: 'lease',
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
    expectedKind: 'lease',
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
    expectedKind: 'lease',
    expected: [
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_company_number', value: '512345678', presentInDocument: true },
      { key: 'fields.start_date', value: '2021-07-01', presentInDocument: true, critical: true },
      { key: 'tenant_hint.contact_name', value: 'רונית דוגמה', presentInDocument: true },
      { key: 'tenant_hint.signatory_name', value: 'אלון דוגמה', presentInDocument: true },
      { key: 'fields.net_area_sqm', value: 190, presentInDocument: true },
      { key: 'fields.rent_per_sqm', value: 22, presentInDocument: true },
    ],
  },
  {
    name: 'commercial-full',
    text: SYNTHETIC_COMMERCIAL_FULL,
    expectedKind: 'lease',
    expected: [
      { key: 'tenant_hint.display_name', value: 'שוכרת מסחר בע"מ', presentInDocument: true, critical: true },
      { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'אחזקות דוגמה בע"מ', presentInDocument: true },
      { key: 'fields.landlord_company_number', value: '512345678', presentInDocument: true },
      { key: 'tenant_hint.contact_name', value: 'רונית דוגמה', presentInDocument: true },
      { key: 'tenant_hint.signatory_name', value: 'אלון דוגמה', presentInDocument: true },
      { key: 'fields.unit_number', value: '12', presentInDocument: true, critical: true },
      { key: 'fields.net_area_sqm', value: 190, presentInDocument: true },
      { key: 'fields.rent_per_sqm', value: 22, presentInDocument: true },
      { key: 'fields.monthly_rent', value: 4180, presentInDocument: true, critical: true },
      { key: 'fields.include_vat', value: false, presentInDocument: true, critical: true },
      { key: 'fields.indexation', value: 'cpi', presentInDocument: true },
      { key: 'fields.guarantee_amount', value: 42600, presentInDocument: true },
      { key: 'fields.start_date', value: '2021-07-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2026-06-30', presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'extension',
    text: SYNTHETIC_EXTENSION,
    expectedKind: 'extension',
    expected: [
      { key: 'tenant_hint.display_name', value: 'דנה דוגמה', presentInDocument: true, critical: true },
      { key: 'fields.start_date', value: '2027-03-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2028-02-28', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4400, presentInDocument: true, critical: true },
    ],
  },
  {
    name: 'low-quality-hebrew',
    text: SYNTHETIC_LOW_QUALITY_HEBREW,
    expectedKind: 'lease',
    expected: [
      { key: 'tenant_hint.display_name', value: 'דנה דוגמה', presentInDocument: true, critical: true },
      { key: 'tenant_hint.id_number', value: '111111118', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'יוסי דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-03-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-02-28', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4200, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '7', presentInDocument: true, critical: true },
    ],
  },
];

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
    { key: 'fields.net_area_sqm', value: extraction.fields.net_area_sqm?.value ?? null },
    { key: 'fields.rent_per_sqm', value: extraction.fields.rent_per_sqm?.value ?? null },
    { key: 'fields.guarantee_amount', value: extraction.fields.guarantee_amount?.value ?? null },
    { key: 'fields.include_vat', value: extraction.fields.include_vat?.value ?? extraction.fields.monthly_rent_includes_vat?.value ?? null },
    { key: 'fields.vat_display', value: extraction.fields.vat_display?.value ?? null },
    { key: 'fields.indexation', value: extraction.fields.indexation?.value?.type ?? null },
    { key: 'fields.insurance_notes', value: extraction.fields.insurance_notes?.value ?? null },
    { key: 'fields.renewal_options', value: extraction.fields.renewal_options?.value ?? null },
    { key: 'tenant_hint.contact_name', value: extraction.tenant_hint.contact_name ?? null },
    { key: 'tenant_hint.signatory_name', value: extraction.tenant_hint.signatory_name ?? null },
    { key: 'fields.property_address', value: extraction.fields.property_address?.value ?? null },
  ];
  const keys = new Set(expected.map((row) => row.key));
  return all.filter((row) => keys.has(row.key));
}

export function measureSyntheticAccuracy(cases: CaseRow[] = SYNTHETIC_ACCURACY_CASES) {
  const documents = [];
  const fieldTotals = new Map<string, { scored: number; correct: number; missing: number; wrong: number; invented: number }>();
  let scored = 0;
  let correct = 0;
  let missing = 0;
  let wrong = 0;
  let invented = 0;
  const started = Date.now();

  for (const row of cases) {
    const caseStarted = Date.now();
    const { extraction } = runLeaseDocumentIntelligence({
      fileName: `${row.name}.pdf`,
      text: row.text,
      pageCount: 1,
    });
    const actual = actualFrom(extraction, row.expected);
    const evaluation = evaluateExtraction(row.expected, actual);
    const kind = detectLeaseDocumentKind(row.text, `${row.name}.pdf`);
    const elapsedMs = Date.now() - caseStarted;
    scored += evaluation.scored;
    correct += evaluation.correct;
    missing += evaluation.missing.length;
    wrong += evaluation.wrongValues.length;
    invented += evaluation.invented.length;

    for (const field of row.expected) {
      const bucket = fieldTotals.get(field.key) ?? { scored: 0, correct: 0, missing: 0, wrong: 0, invented: 0 };
      const got = actual.find((item) => item.key === field.key)?.value ?? null;
      if (!field.presentInDocument) {
        if (got != null && String(got).trim() !== '') bucket.invented += 1;
      } else {
        bucket.scored += 1;
        if (got == null || String(got).trim() === '') bucket.missing += 1;
        else if (String(got).trim().toLowerCase() === String(field.value).trim().toLowerCase()) bucket.correct += 1;
        else bucket.wrong += 1;
      }
      fieldTotals.set(field.key, bucket);
    }

    documents.push({
      name: row.name,
      elapsedMs,
      scored: evaluation.scored,
      correct: evaluation.correct,
      accuracy: evaluation.accuracy,
      missing: evaluation.missing,
      wrongValues: evaluation.wrongValues,
      invented: evaluation.invented,
      kind,
      expectedKind: row.expectedKind ?? null,
      kindOk: row.expectedKind ? kind === row.expectedKind : null,
      actual,
    });
  }

  return {
    documentCount: cases.length,
    scored,
    correct,
    missing,
    wrong,
    invented,
    accuracy: scored === 0 ? 0 : correct / scored,
    elapsedMs: Date.now() - started,
    fields: Object.fromEntries(fieldTotals),
    documents,
  };
}
