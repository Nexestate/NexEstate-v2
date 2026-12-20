import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';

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
 * After pipeline re-parse, keep user-corrected extraction fields and marked tenant hints.
 * Does not touch match overrides or wizard state (caller responsibility).
 */
export function mergeExtractionAfterReparse(
  previous: AiLeaseExtraction,
  reparsed: AiLeaseExtraction,
): AiLeaseExtraction {
  const mergedFields: AiLeaseExtractionFields = { ...reparsed.fields };
  for (const key of Object.keys(previous.fields) as Array<keyof AiLeaseExtractionFields>) {
    const prevField = previous.fields[key];
    if (fieldWasUserEdited(prevField) && prevField !== undefined) {
      (mergedFields as Record<string, unknown>)[key as string] = prevField;
    }
  }

  const tenant_hint = { ...reparsed.tenant_hint };
  const hintKeys = Object.keys(previous.tenant_hint) as Array<keyof AiLeaseExtraction['tenant_hint']>;
  for (const key of hintKeys) {
    if (key === 'display_name' && tenantHintWasEdited(previous, key)) {
      tenant_hint.display_name = previous.tenant_hint.display_name;
      tenant_hint.company_name = previous.tenant_hint.company_name ?? tenant_hint.company_name;
      tenant_hint.company_number = previous.tenant_hint.company_number ?? tenant_hint.company_number;
      continue;
    }
    if (tenantHintWasEdited(previous, key)) {
      (tenant_hint as Record<string, unknown>)[key] = (previous.tenant_hint as Record<string, unknown>)[key];
    }
  }

  const manualKeys = (previous.document_meta as { manual_tenant_hint_keys?: string[] }).manual_tenant_hint_keys;

  return {
    ...reparsed,
    tenant_hint,
    fields: mergedFields,
    document_meta: {
      ...reparsed.document_meta,
      ...(manualKeys?.length ? { manual_tenant_hint_keys: manualKeys } : {}),
    },
  };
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