import { correctExtractedField, correctTenantHint, type TenantHintKey } from './correctExtractedField';
import type { FieldReviewDecision, FieldReviewState } from './leaseImportReviewGate';
import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import { parseDisplayDateToIso, isLeaseDateKey } from './leaseImportDisplayFormat';

const TENANT_PREFIX = 'tenant.';

function tenantKeyFromReviewKey(key: string): TenantHintKey | null {
  if (!key.startsWith(TENANT_PREFIX)) return null;
  return key.slice(TENANT_PREFIX.length) as TenantHintKey;
}

/** Applies a user-entered or chosen display string onto the extraction payload (the draft source of truth). */
export function applyUserFieldValueToExtraction(
  extraction: AiLeaseExtraction,
  key: string,
  rawDisplay: string,
): AiLeaseExtraction {
  const tKey = tenantKeyFromReviewKey(key);
  if (tKey) return correctTenantHint(extraction, tKey, rawDisplay);
  return correctExtractedField(extraction, key as keyof AiLeaseExtractionFields, rawDisplay);
}

function fieldDisplayForCompare(
  key: keyof AiLeaseExtractionFields,
  value: unknown,
): string {
  if (value == null) return '';
  if (isLeaseDateKey(key) && typeof value === 'string') {
    const iso = value;
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
  }
  return String(value).trim();
}

/**
 * Marks a field as user-approved without altering the parsed value when it already matches.
 * Reparse/rescan merges treat `approved_value` like a manual edit.
 */
export function sealExtractedFieldApproval(
  extraction: AiLeaseExtraction,
  key: keyof AiLeaseExtractionFields,
  displayValue: string,
): AiLeaseExtraction {
  const trimmed = displayValue.trim();
  if (!trimmed || trimmed === '—' || trimmed.startsWith('חסר')) return extraction;
  const fieldKey = key;
  const current = extraction.fields[fieldKey];
  const curVal = current && typeof current === 'object' && 'value' in current ? current.value : null;
  const curDisplay = fieldDisplayForCompare(fieldKey, curVal);
  if (curDisplay && curDisplay !== trimmed) {
    return correctExtractedField(extraction, fieldKey, trimmed);
  }
  if (parseDisplayDateToIso(trimmed) && isLeaseDateKey(fieldKey) && curVal !== parseDisplayDateToIso(trimmed)) {
    return correctExtractedField(extraction, fieldKey, trimmed);
  }
  const base =
    current && typeof current === 'object'
      ? current
      : { source_page: 1, confidence: 1, value: parseDisplayDateToIso(trimmed) ?? trimmed };
  return {
    ...extraction,
    fields: {
      ...extraction.fields,
      [fieldKey]: {
        ...base,
        approved_value: 'value' in base ? base.value : parseDisplayDateToIso(trimmed) ?? trimmed,
      },
    },
  };
}

/** Confirmed review decisions are written into extraction so reload / reparse keep the user's choice. */
export function applyFieldReviewDecisionToExtraction(
  extraction: AiLeaseExtraction,
  key: string,
  decision: FieldReviewDecision,
): AiLeaseExtraction {
  if (decision.status !== 'confirmed' || !decision.value?.trim()) return extraction;
  const value = decision.value.trim();
  const tKey = tenantKeyFromReviewKey(key);
  if (tKey) return correctTenantHint(extraction, tKey, value);
  return sealExtractedFieldApproval(extraction, key as keyof AiLeaseExtractionFields, value);
}

export function mergeFieldReviewState(
  prev: FieldReviewState | undefined,
  changes: Record<string, FieldReviewDecision | null>,
): FieldReviewState {
  const fieldReview = { ...(prev ?? {}) };
  for (const [key, decision] of Object.entries(changes)) {
    if (decision) fieldReview[key] = decision;
    else delete fieldReview[key];
  }
  return fieldReview;
}

/** Restore the first extracted value when the user edits went wrong. */
export function restoreExtractedFieldFromOriginal(
  extraction: AiLeaseExtraction,
  key: keyof AiLeaseExtractionFields,
): AiLeaseExtraction {
  const current = extraction.fields[key];
  if (!current || typeof current !== 'object' || !('value' in current)) return extraction;
  const original =
    'original_value' in current && current.original_value != null && current.original_value !== ''
      ? current.original_value
      : current.value;
  return correctExtractedField(extraction, key, fieldDisplayForCompare(key, original));
}

export function applyFieldReviewBatchToExtraction(
  extraction: AiLeaseExtraction,
  changes: Record<string, FieldReviewDecision | null>,
): AiLeaseExtraction {
  let next = extraction;
  for (const [key, decision] of Object.entries(changes)) {
    if (decision?.status === 'confirmed') next = applyFieldReviewDecisionToExtraction(next, key, decision);
  }
  return next;
}