import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import { mergeExtractionsFieldLevel } from './fieldLevelMerge';

export function fieldWasUserEdited(field: AiLeaseExtractionFields[keyof AiLeaseExtractionFields] | undefined): boolean {
  if (!field || typeof field !== 'object') return false;
  if ('value_kind' in field && field.value_kind === 'corrected') return true;
  if ('correction_history' in field && Array.isArray(field.correction_history) && field.correction_history.length > 0) {
    return true;
  }
  if ('approved_value' in field && field.approved_value != null && field.approved_value !== '') return true;
  return false;
}

/** Tenant hints with user markers in document_meta (optional) or corrected fields in extraction. */
function tenantHintWasEdited(prev: AiLeaseExtraction, key: keyof AiLeaseExtraction['tenant_hint']): boolean {
  const markers = prev.document_meta as { manual_tenant_hint_keys?: string[] };
  if (markers.manual_tenant_hint_keys?.includes(key)) return true;
  return false;
}

/**
 * After pipeline re-parse: user corrections win, values the new parse missed are retained (flagged),
 * disagreements are kept for review. Does not touch match overrides or wizard state.
 */
export function mergeExtractionAfterReparse(
  previous: AiLeaseExtraction,
  reparsed: AiLeaseExtraction,
): AiLeaseExtraction {
  const merged = mergeExtractionsFieldLevel(previous, reparsed, 'reparse').extraction;
  if (tenantHintWasEdited(previous, 'display_name')) {
    merged.tenant_hint.company_name = previous.tenant_hint.company_name ?? merged.tenant_hint.company_name;
    merged.tenant_hint.company_number = previous.tenant_hint.company_number ?? merged.tenant_hint.company_number;
  }
  return merged;
}

/** Mark tenant hint key as manually edited (persisted with extraction in queue meta). */
export function markTenantHintManual(extraction: AiLeaseExtraction, key: string): AiLeaseExtraction {
  const cur = (extraction.document_meta as { manual_tenant_hint_keys?: string[] }).manual_tenant_hint_keys ?? [];
  if (cur.includes(key)) return extraction;
  return {
    ...extraction,
    document_meta: {
      ...extraction.document_meta,
      manual_tenant_hint_keys: [...cur, key],
    },
  };
}