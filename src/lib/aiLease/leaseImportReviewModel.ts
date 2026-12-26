import type { AiLeaseExistingLeaseSnapshot, AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import { LEASE_IMPORT_CRITICAL_KEYS, LEASE_IMPORT_FIELD_GROUPS } from './leaseImportFieldGroups';
import { monetaryRentScheduleText } from './commercialRentBreakdown';
import { formatIndexationValueHe } from './indexationPresentation';
import { formatIncludeVatForUser, vatChargeModeFromDisplay, vatChargeModeLabelHe } from '../vatPresentation';
import { formatIsoDateHe, isLeaseDateKey } from './leaseImportDisplayFormat';
import { formatVatRatePercentHe } from '../vatRates';
import { isDocumentImplicitlyVerified } from './leaseImportDocumentVerification';

export type FieldValueSource = 'document' | 'system' | 'inferred' | 'manual' | 'missing' | 'computed';

export type LeaseImportReviewRow = {
  key: keyof AiLeaseExtractionFields;
  labelHe: string;
  documentValue: string;
  systemValue: string | null;
  proposedValue: string;
  source: FieldValueSource;
  conflict: boolean;
  needsReview: boolean;
  critical: boolean;
  sourcePage?: number;
  sourceSnippet?: string;
  sourceClause?: string;
  retainedFrom?: 'prior_scan' | 'prior_parse';
  /** Values an earlier read produced that disagree with the shown value. */
  alternateValues?: string[];
  /** Previous manual values, oldest first. Local draft only. */
  correctionHistory?: string[];
};

export type ReviewFilter = 'needs_review' | 'conflicts' | 'missing' | 'extracted' | 'all';

function formatFieldValue(
  key: keyof AiLeaseExtractionFields,
  value: unknown,
): string {
  if (value == null || value === '') return '';
  if (isLeaseDateKey(key) && typeof value === 'string') return formatIsoDateHe(value);
  if (key === 'vat_display' && typeof value === 'string') {
    const mode = vatChargeModeFromDisplay(value);
    return mode === 'needs_verification' ? value : vatChargeModeLabelHe(mode);
  }
  if (key === 'vat_rate' && typeof value === 'number') return formatVatRatePercentHe(value);
  if (key === 'include_vat' && typeof value === 'boolean') return formatIncludeVatForUser(value);
  if (key === 'indexation' && typeof value === 'object' && value !== null) {
    return formatIndexationValueHe(value as Parameters<typeof formatIndexationValueHe>[0]) || '';
  }
  if (key === 'rent_schedule') {
    return monetaryRentScheduleText(String(value)) ?? String(value);
  }
  if (
    typeof value === 'number' &&
    (key === 'monthly_rent' ||
      key === 'annual_rent' ||
      key === 'deposit' ||
      key === 'guarantee_amount' ||
      key === 'rent_per_sqm' ||
      key === 'management_fee' ||
      key === 'arnona' ||
      key === 'extra_payments' ||
      key === 'promissory_note')
  ) {
    const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  }
  if (key === 'shared_area_percent' && typeof value === 'number') return `${value}%`;
  return String(value);
}

function fieldSource(
  field: AiLeaseExtractionFields[keyof AiLeaseExtractionFields] | undefined,
  display: string,
): FieldValueSource {
  if (!display) return 'missing';
  if (!field || typeof field !== 'object') return 'document';
  if ('value_kind' in field) {
    if (field.value_kind === 'corrected') return 'manual';
    if (field.value_kind === 'inferred') return 'inferred';
  }
  return 'document';
}

function systemValueForKey(
  key: keyof AiLeaseExtractionFields,
  existing: AiLeaseExistingLeaseSnapshot | null | undefined,
): string | null {
  if (!existing) return null;
  if (key === 'start_date') return existing.start_date ? formatIsoDateHe(existing.start_date.slice(0, 10)) : null;
  if (key === 'end_date') return existing.end_date ? formatIsoDateHe(existing.end_date.slice(0, 10)) : null;
  if (key === 'monthly_rent') return existing.monthly_rent != null ? String(existing.monthly_rent) : null;
  if (key === 'deposit') return existing.deposit != null ? String(existing.deposit) : null;
  if (key === 'include_vat' && existing.include_vat != null) {
    return formatIncludeVatForUser(existing.include_vat);
  }
  if (key === 'vat_rate' && existing.vat_rate != null) return formatVatRatePercentHe(existing.vat_rate);
  return null;
}

export function buildLeaseImportReviewRows(input: {
  extraction: AiLeaseExtraction;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  documentText?: string | null;
}): LeaseImportReviewRow[] {
  const { extraction, existingLease, documentText } = input;
  const rows: LeaseImportReviewRow[] = [];

  for (const group of LEASE_IMPORT_FIELD_GROUPS) {
    for (const { key, labelHe, critical } of group.keys) {
      const own = extraction.fields[key];
      const ownRaw = own && typeof own === 'object' && 'value' in own ? own.value : null;
      // One VAT row: when only the boolean was read, show it as the matching charge mode.
      const vatFallback =
        key === 'vat_display' && (ownRaw == null || ownRaw === '') && typeof extraction.fields.include_vat?.value === 'boolean'
          ? extraction.fields.include_vat
          : undefined;
      const field = vatFallback ?? own;
      const raw = vatFallback
        ? vatChargeModeLabelHe(vatFallback.value ? 'included_in_rent' : 'added_on_top')
        : ownRaw;
      const documentValue = formatFieldValue(key, raw);
      const systemValue = systemValueForKey(key, existingLease);
      const source = fieldSource(field, documentValue);
      const scanConflict = Boolean(
        documentValue &&
          field &&
          typeof field === 'object' &&
          field.alternate_values?.length &&
          field.value_kind !== 'corrected',
      );
      const conflict =
        Boolean(systemValue && documentValue && systemValue !== documentValue) || scanConflict;
      const lowConfidence =
        Boolean(documentValue) && field && typeof field === 'object' && 'confidence' in field
          ? (field.confidence ?? 1) < 0.62
          : false;
      const isCritical = critical ?? LEASE_IMPORT_CRITICAL_KEYS.includes(key);
      let needsReview =
        source === 'inferred' ||
        lowConfidence ||
        conflict ||
        (isCritical && !documentValue);

      const draft = {
        key,
        labelHe,
        documentValue: documentValue || '—',
        systemValue,
        proposedValue: documentValue || systemValue || '',
        source,
        conflict,
        needsReview,
        critical: isCritical,
        alternateValues: scanConflict
          ? (field?.alternate_values ?? [])
              .map((v) => formatFieldValue(key, v))
              .filter((v) => v && v !== documentValue)
          : undefined,
      };
      if (isDocumentImplicitlyVerified(extraction, draft, documentText)) {
        needsReview = false;
      }

      rows.push({
        key,
        labelHe,
        documentValue: documentValue || '—',
        systemValue,
        proposedValue: documentValue || systemValue || '',
        source,
        conflict,
        needsReview,
        critical: isCritical,
        sourcePage: field && 'source_page' in field ? field.source_page : undefined,
        sourceSnippet:
          field && 'source_snippet' in field ? field.source_snippet : undefined,
        sourceClause:
          field && 'source_clause' in field ? field.source_clause : undefined,
        retainedFrom: field?.retained_from,
        alternateValues: draft.alternateValues,
        correctionHistory:
          field && 'correction_history' in field && Array.isArray(field.correction_history)
            ? field.correction_history
                .map((entry) => formatFieldValue(key, entry.value))
                .filter((value) => value && value !== documentValue)
            : undefined,
      });
    }
  }
  return rows;
}

export function filterReviewRows(rows: LeaseImportReviewRow[], filter: ReviewFilter): LeaseImportReviewRow[] {
  switch (filter) {
    case 'needs_review':
      return rows.filter((r) => r.needsReview);
    case 'conflicts':
      return rows.filter((r) => r.conflict);
    case 'missing':
      return rows.filter((r) => r.source === 'missing' && r.critical);
    case 'extracted':
      return rows.filter((r) => r.source === 'document' || r.source === 'manual');
    case 'all':
    default:
      return rows;
  }
}

export function countReviewStats(rows: LeaseImportReviewRow[]): {
  needsReview: number;
  missingCritical: number;
  conflicts: number;
} {
  return {
    needsReview: rows.filter((r) => r.needsReview).length,
    missingCritical: rows.filter((r) => r.critical && r.source === 'missing').length,
    conflicts: rows.filter((r) => r.conflict).length,
  };
}

export function sourceLabelHe(source: FieldValueSource): string {
  switch (source) {
    case 'document':
      return 'מהמסמך';
    case 'system':
      return 'מהמערכת';
    case 'inferred':
      return 'מחושב';
    case 'manual':
      return 'הוזן ידנית';
    case 'computed':
      return 'מחושב';
    case 'missing':
      return 'דורש אימות';
    default:
      return '—';
  }
}