import { measureSyntheticAccuracy } from '../src/lib/aiLease/documentUnderstanding/measureSyntheticAccuracy.ts';
import {
  HELD_OUT_DENSE_OPTIONS,
  HELD_OUT_MULTIPAGE_ENGLISH,
  HELD_OUT_MULTIPAGE_HEBREW,
  HELD_OUT_PARTY_ROLES,
} from '../src/lib/aiLease/fixtures/heldOutLeaseMatrix.ts';

const report = measureSyntheticAccuracy([
  {
    name: 'heldout-multipage-hebrew',
    text: HELD_OUT_MULTIPAGE_HEBREW,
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
    expected: [
      { key: 'tenant_hint.display_name', value: 'דנה דוגמה', presentInDocument: true, critical: true },
      { key: 'fields.landlord_name', value: 'יוסי דוגמה', presentInDocument: true },
      { key: 'fields.start_date', value: '2026-06-01', presentInDocument: true, critical: true },
      { key: 'fields.end_date', value: '2027-05-31', presentInDocument: true, critical: true },
      { key: 'fields.monthly_rent', value: 4900, presentInDocument: true, critical: true },
      { key: 'fields.unit_number', value: '5', presentInDocument: true, critical: true },
    ],
  },
]);

console.log(
  JSON.stringify(
    {
      documents: report.documentCount,
      scored: report.scored,
      correct: report.correct,
      missing: report.missing,
      wrong: report.wrong,
      invented: report.invented,
      accuracy: report.accuracy,
      elapsedMs: report.elapsedMs,
      perDocument: report.documents.map((row) => ({
        name: row.name,
        scored: row.scored,
        correct: row.correct,
        missing: row.missing,
        wrong: row.wrongValues,
        invented: row.invented,
        elapsedMs: row.elapsedMs,
      })),
    },
    null,
    2,
  ),
);
