import { roundMoney } from './moneyAmount';
import { pickLeaseTermYears } from './leaseDateHe';
import type { AiLeaseExtraction, AiLeaseExtractionFields, AiLeaseFieldProvenance } from './types';
import type { LeaseImportReviewRow } from './leaseImportReviewModel';
import { isValidIsraeliCompanyId } from './israeliCompanyId';
import { vatChargeModeFromDisplay } from '../vatPresentation';

const LOW_CONFIDENCE_REVIEW = 0.62;

function fieldNode(
  extraction: AiLeaseExtraction,
  key: keyof AiLeaseExtractionFields,
): (AiLeaseFieldProvenance & { value?: unknown }) | undefined {
  const f = extraction.fields[key];
  return f && typeof f === 'object' ? f : undefined;
}

function isoYmd(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

function daysBetween(start: string, end: string): number | null {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

function moneyClose(a: number, b: number, tolerance = 0.03): boolean {
  const ref = Math.max(Math.abs(a), Math.abs(b), 1);
  return Math.abs(a - b) / ref <= tolerance;
}

/** Clause / label context in snippet — not a fake confidence score. */
export function hasStrongDocumentAnchor(
  field: (AiLeaseFieldProvenance & { value?: unknown }) | undefined,
): boolean {
  if (!field || field.value == null || field.value === '') return false;
  const page = 'source_page' in field ? field.source_page : undefined;
  const snippet = ('source_snippet' in field ? field.source_snippet : undefined) ?? '';
  const clause = ('source_clause' in field ? field.source_clause : undefined) ?? '';
  const hay = `${clause}\n${snippet}`;
  if (typeof page === 'number' && page >= 1 && hay.trim().length >= 12) return true;
  if (typeof page === 'number' && page >= 1 && hay.length >= 6 && /סעיף|תחילת|שכירות|סיום|דמי|מע["״']?מ/i.test(hay)) {
    return true;
  }
  return false;
}

function startDateAnchored(field: (AiLeaseFieldProvenance & { value?: unknown }) | undefined): boolean {
  const hay = `${field?.source_clause ?? ''}\n${field?.source_snippet ?? ''}`;
  return /תחילת|החל\s*מ|commencement|start\s*date/i.test(hay) || /סעיף\s*3[.:]\s*1|3[.:]\s*1\b/.test(hay);
}

function endDateAnchored(field: (AiLeaseFieldProvenance & { value?: unknown }) | undefined): boolean {
  const hay = `${field?.source_clause ?? ''}\n${field?.source_snippet ?? ''}`;
  return /סיום|ועד|expiry|end\s*date|תקופה/i.test(hay);
}

export function leaseDatesCoherent(extraction: AiLeaseExtraction, documentText?: string | null): boolean {
  const start = isoYmd(extraction.fields.start_date?.value);
  const end = isoYmd(extraction.fields.end_date?.value);
  if (!start) return false;
  if (end) {
    const span = daysBetween(start, end);
    if (span == null || span < 1) return false;
    const term = pickLeaseTermYears(documentText ?? '');
    if (term.years != null && span != null) {
      const expected = term.years * 365;
      if (Math.abs(span - expected) > 45) return false;
    }
    return (
      (hasStrongDocumentAnchor(fieldNode(extraction, 'start_date')) && startDateAnchored(fieldNode(extraction, 'start_date'))) ||
      (hasStrongDocumentAnchor(fieldNode(extraction, 'end_date')) && endDateAnchored(fieldNode(extraction, 'end_date')))
    );
  }
  const startField = fieldNode(extraction, 'start_date');
  return hasStrongDocumentAnchor(startField) && startDateAnchored(startField);
}

function moneyFieldsCoherent(extraction: AiLeaseExtraction, key: keyof AiLeaseExtractionFields): boolean {
  const monthly = extraction.fields.monthly_rent?.value;
  const annual = extraction.fields.annual_rent?.value;
  const perSqm = extraction.fields.rent_per_sqm?.value;
  const net = extraction.fields.net_area_sqm?.value;
  if (key === 'monthly_rent' && typeof monthly === 'number' && typeof annual === 'number') {
    return moneyClose(monthly * 12, annual, 0.04);
  }
  if (key === 'annual_rent' && typeof monthly === 'number' && typeof annual === 'number') {
    return moneyClose(monthly * 12, annual, 0.04);
  }
  if (
    (key === 'monthly_rent' || key === 'rent_per_sqm' || key === 'net_area_sqm') &&
    typeof monthly === 'number' &&
    typeof perSqm === 'number' &&
    typeof net === 'number' &&
    net > 0
  ) {
    return moneyClose(roundMoney(perSqm * net), monthly, 0.06);
  }
  if (key === 'net_area_sqm' || key === 'gross_area_sqm') {
    const n = extraction.fields.net_area_sqm?.value;
    const g = extraction.fields.gross_area_sqm?.value;
    if (typeof n === 'number' && typeof g === 'number') return n <= g + 0.01;
  }
  return false;
}

function vatCoherent(extraction: AiLeaseExtraction): boolean {
  const display = extraction.fields.vat_display?.value;
  const include = extraction.fields.include_vat?.value;
  if (typeof display !== 'string' || typeof include !== 'boolean') return false;
  const mode = vatChargeModeFromDisplay(display);
  if (mode === 'needs_verification') return false;
  const included = mode === 'included_in_rent';
  return included === include;
}

/**
 * Cross-check extraction so clear document reads do not stay in "needs confirmation"
 * when anchors and related fields agree. Never overrides conflicts or alternate readings.
 */
export function isDocumentImplicitlyVerified(
  extraction: AiLeaseExtraction,
  row: Pick<
    LeaseImportReviewRow,
    'key' | 'conflict' | 'alternateValues' | 'source' | 'documentValue' | 'needsReview'
  >,
  documentText?: string | null,
): boolean {
  if (row.conflict || row.alternateValues?.length) return false;
  if (!row.documentValue || row.documentValue === '—') return false;
  if (row.source === 'missing' || row.source === 'manual') return false;

  const field = fieldNode(extraction, row.key);
  if (field?.value_kind === 'corrected') return false;
  const rawConf = field && 'confidence' in field ? (field.confidence ?? 1) : 1;
  if (rawConf >= LOW_CONFIDENCE_REVIEW && row.source === 'document' && field?.value_kind !== 'inferred') {
    return true;
  }

  if (!hasStrongDocumentAnchor(field)) return false;

  if (row.key === 'start_date' || row.key === 'end_date' || row.key === 'signature_date') {
    return leaseDatesCoherent(extraction, documentText);
  }

  if (
    row.key === 'monthly_rent' ||
    row.key === 'annual_rent' ||
    row.key === 'rent_per_sqm' ||
    row.key === 'net_area_sqm' ||
    row.key === 'gross_area_sqm'
  ) {
    return moneyFieldsCoherent(extraction, row.key) || (rawConf >= 0.55 && row.source === 'document');
  }

  if (row.key === 'vat_display' || row.key === 'include_vat') {
    return vatCoherent(extraction);
  }

  if (row.key === 'landlord_company_number') {
    const company = String(field?.value ?? '').replace(/\D/g, '');
    if (company) return isValidIsraeliCompanyId(company.padStart(9, '0').slice(-9));
  }

  if (field?.value_kind === 'inferred') return moneyFieldsCoherent(extraction, row.key);

  return rawConf >= 0.55 && row.source === 'document';
}