import type { AiLeaseExtraction } from './types';

export type DocumentCorpusCaseId =
  | 'commercial_standard'
  | 'residential_standard'
  | 'long_lease'
  | 'annex_renewal'
  | 'extension'
  | 'scanned_noisy'
  | 'faded_scan'
  | 'tabular_rent'
  | 'bilingual_en_he'
  | 'multi_company_signatories';

export type DocumentCorpusCase = {
  id: DocumentCorpusCaseId;
  labelHe: string;
  fixtureId?: string;
  /** Expected field keys for accuracy denominator */
  representativeFields: string[];
};

export const DOCUMENT_CORPUS_MATRIX: DocumentCorpusCase[] = [
  {
    id: 'commercial_standard',
    labelHe: 'חוזה מסחרי',
    fixtureId: 'synthetic-lease-office-tlv-001',
    representativeFields: ['monthly_rent', 'start_date', 'tenant_hint', 'property_address'],
  },
  {
    id: 'residential_standard',
    labelHe: 'חוזה מגורים',
    fixtureId: 'synthetic-lease-residential-001',
    representativeFields: ['monthly_rent', 'start_date', 'end_date', 'deposit'],
  },
  {
    id: 'annex_renewal',
    labelHe: 'נספח חידוש',
    representativeFields: ['monthly_rent', 'start_date', 'annex_effective_date'],
  },
  {
    id: 'scanned_noisy',
    labelHe: 'סריקה רועשת',
    representativeFields: ['monthly_rent', 'start_date', 'signature_date'],
  },
  { id: 'long_lease', labelHe: 'חוזה ארוך', representativeFields: ['start_date', 'end_date', 'rent_schedule'] },
  { id: 'extension', labelHe: 'הארכה', representativeFields: ['end_date', 'renewal_options'] },
  { id: 'faded_scan', labelHe: 'דהוי', representativeFields: ['monthly_rent', 'tenant_hint'] },
  { id: 'tabular_rent', labelHe: 'טבלת שכירות', representativeFields: ['rent_schedule', 'monthly_rent'] },
  { id: 'bilingual_en_he', labelHe: 'דו-לשוני', representativeFields: ['landlord_name', 'tenant_hint'] },
  {
    id: 'multi_company_signatories',
    labelHe: 'מספר חברות וחותמים',
    representativeFields: ['signatory_name', 'landlord_company_number', 'tenant_hint'],
  },
];

export type FieldEvaluation = {
  field: string;
  expected: unknown;
  actual: unknown;
  status: 'match' | 'missing' | 'wrong' | 'not_in_document';
};

export type DocumentEvaluationMetrics = {
  caseId: DocumentCorpusCaseId;
  ocrQualityScore: number | null;
  parserQualityScore: number;
  fieldAccuracyPercent: number;
  missingRatePercent: number;
  wrongRatePercent: number;
  processingMs: number | null;
  fields: FieldEvaluation[];
};

function fieldValue(extraction: AiLeaseExtraction, key: string): unknown {
  if (key === 'tenant_hint') return extraction.tenant_hint.display_name;
  const f = extraction.fields[key as keyof typeof extraction.fields];
  if (f && typeof f === 'object' && f !== null && 'value' in f) return (f as { value: unknown }).value;
  return undefined;
}

export function evaluateExtractionAgainstExpected(
  caseId: DocumentCorpusCaseId,
  extraction: AiLeaseExtraction,
  expected: Record<string, unknown>,
  opts?: { ocrQualityScore?: number | null; processingMs?: number | null },
): DocumentEvaluationMetrics {
  const def = DOCUMENT_CORPUS_MATRIX.find((c) => c.id === caseId);
  const keys = def?.representativeFields ?? Object.keys(expected);
  const fields: FieldEvaluation[] = keys.map((field) => {
    const exp = expected[field];
    const act = fieldValue(extraction, field);
    if (exp === undefined || exp === null) {
      return { field, expected: exp, actual: act, status: 'not_in_document' };
    }
    if (act == null || act === '') return { field, expected: exp, actual: act, status: 'missing' };
    if (String(act).replace(/\s+/g, '') === String(exp).replace(/\s+/g, '')) {
      return { field, expected: exp, actual: act, status: 'match' };
    }
    return { field, expected: exp, actual: act, status: 'wrong' };
  });

  const scored = fields.filter((f) => f.status !== 'not_in_document');
  const match = scored.filter((f) => f.status === 'match').length;
  const missing = scored.filter((f) => f.status === 'missing').length;
  const wrong = scored.filter((f) => f.status === 'wrong').length;
  const denom = scored.length || 1;

  return {
    caseId,
    ocrQualityScore: opts?.ocrQualityScore ?? null,
    parserQualityScore: Math.round((match / denom) * 100),
    fieldAccuracyPercent: Math.round((match / denom) * 100),
    missingRatePercent: Math.round((missing / denom) * 100),
    wrongRatePercent: Math.round((wrong / denom) * 100),
    processingMs: opts?.processingMs ?? null,
    fields,
  };
}

export function matrixAggregate(metrics: DocumentEvaluationMetrics[]): {
  averageAccuracy: number;
  casesRun: number;
  below85: DocumentCorpusCaseId[];
} {
  if (metrics.length === 0) return { averageAccuracy: 0, casesRun: 0, below85: [] };
  const averageAccuracy = Math.round(
    metrics.reduce((s, m) => s + m.fieldAccuracyPercent, 0) / metrics.length,
  );
  return {
    averageAccuracy,
    casesRun: metrics.length,
    below85: metrics.filter((m) => m.fieldAccuracyPercent < 85).map((m) => m.caseId),
  };
}