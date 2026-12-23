import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import { isLeaseDateKey, parseDisplayDateToIso } from './leaseImportDisplayFormat';
import { vatChargeModeFromDisplay, vatChargeModeLabelHe } from '../vatPresentation';

type FieldKey = keyof AiLeaseExtractionFields;

function parseCorrectedValue(key: FieldKey, raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isLeaseDateKey(key)) return parseDisplayDateToIso(trimmed) ?? trimmed;
  if (
    key === 'monthly_rent' ||
    key === 'deposit' ||
    key === 'management_fee' ||
    key === 'guarantee_amount' ||
    key === 'extra_payments' ||
    key === 'arnona' ||
    key === 'rent_per_sqm' ||
    key === 'vat_rate' ||
    key === 'notice_period_days' ||
    key === 'floor' ||
    key === 'net_area_sqm' ||
    key === 'gross_area_sqm' ||
    key === 'shared_area_sqm' ||
    key === 'shared_area_percent' ||
    key === 'rent_area_sqm' ||
    key === 'promissory_note' ||
    key === 'annual_rent' ||
    key === 'payment_day'
  ) {
    const n = Number(trimmed.replace(/[,\s₪%]/g, ''));
    if (!Number.isFinite(n)) return null;
    if (key === 'vat_rate') return n > 1 ? n / 100 : n;
    if (key === 'notice_period_days' || key === 'payment_day') return Math.round(n);
    return n;
  }
  if (key === 'include_vat' || key === 'monthly_rent_includes_vat') {
    if (/^(true|כן|yes|1)$/i.test(trimmed)) return true;
    if (/^(false|לא|no|0)$/i.test(trimmed)) return false;
    return null;
  }
  return trimmed;
}

/** Manual correction stays on the extraction payload only — never writes leases. */
export function correctExtractedField(
  extraction: AiLeaseExtraction,
  key: FieldKey,
  raw: string,
): AiLeaseExtraction {
  const current = extraction.fields[key];
  const value = parseCorrectedValue(key, raw);
  const previousHistory =
    current && 'correction_history' in current && Array.isArray(current.correction_history)
      ? current.correction_history
      : [];
  const nextField = {
    ...(current ?? { source_page: 1, confidence: 1 }),
    original_value: current && 'original_value' in current ? current.original_value : current && 'value' in current ? current.value : null,
    approved_value: value,
    value_kind: 'corrected' as const,
    value,
    confidence: 1,
    source_snippet: 'תיקון ידני',
    correction_history: [...previousHistory, { at: new Date().toISOString(), value }],
  };
  const next: AiLeaseExtraction = {
    ...extraction,
    fields: {
      ...extraction.fields,
      [key]: nextField,
    },
  };
  if (key === 'vat_display') {
    const mode = vatChargeModeFromDisplay(String(value ?? ''));
    if (mode !== 'needs_verification') {
      (nextField as { value: unknown }).value = vatChargeModeLabelHe(mode);
      (nextField as { approved_value: unknown }).approved_value = vatChargeModeLabelHe(mode);
    }
    // In the extraction, include_vat means "the rent amount already includes VAT".
    const includes = mode === 'included_in_rent' ? true : mode === 'added_on_top' ? false : null;
    const raw = includes == null ? '' : String(includes);
    return correctExtractedField(correctExtractedField(next, 'include_vat', raw), 'monthly_rent_includes_vat', raw);
  }
  return next;
}

export type TenantHintKey = keyof Pick<
  AiLeaseExtraction['tenant_hint'],
  | 'display_name'
  | 'company_name'
  | 'company_number'
  | 'id_number'
  | 'phone'
  | 'extra_phone'
  | 'email'
  | 'address'
  | 'business_address'
  | 'contact_name'
  | 'signatory_name'
  | 'signatory_id_number'
>;

/** Manual tenant-hint correction stays on the local extraction payload. */
export function correctTenantHint(extraction: AiLeaseExtraction, key: TenantHintKey, raw: string): AiLeaseExtraction {
  const trimmed = raw.trim();
  const next = {
    ...extraction,
    tenant_hint: {
      ...extraction.tenant_hint,
      [key]: trimmed || undefined,
      ...(key === 'display_name' ? { display_name: trimmed || 'לא זוהה שם שוכר' } : {}),
    },
  };
  const manual = (next.document_meta as { manual_tenant_hint_keys?: string[] }).manual_tenant_hint_keys ?? [];
  if (!manual.includes(key)) {
    next.document_meta = { ...next.document_meta, manual_tenant_hint_keys: [...manual, key] };
  }
  return next;
}
