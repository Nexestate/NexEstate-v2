/** Per-field provenance from document extraction (synthetic pilot). */
export type AiLeaseFieldProvenance = {
  source_page: number;
  confidence: number;
  source_snippet?: string;
};

export type AiLeaseScalarField<T> = AiLeaseFieldProvenance & {
  value: T;
};

export type AiLeaseMoneyField = AiLeaseFieldProvenance & {
  value: number | null;
  currency: 'ILS';
};

export type AiLeaseIndexationValue = {
  type: 'cpi' | 'fixed' | 'none' | 'other' | 'unknown';
  frequency_months?: number | null;
  notes?: string;
};

export type AiLeaseIndexationField = AiLeaseFieldProvenance & {
  value: AiLeaseIndexationValue | null;
};

export type AiLeaseExtractionFields = {
  start_date?: AiLeaseScalarField<string | null>;
  end_date?: AiLeaseScalarField<string | null>;
  monthly_rent?: AiLeaseMoneyField;
  deposit?: AiLeaseMoneyField;
  include_vat?: AiLeaseScalarField<boolean | null>;
  vat_rate?: AiLeaseScalarField<number | null>;
  monthly_rent_includes_vat?: AiLeaseScalarField<boolean | null>;
  indexation?: AiLeaseIndexationField;
  renewal_options?: AiLeaseScalarField<string | null>;
  notice_period_days?: AiLeaseScalarField<number | null>;
  special_terms?: AiLeaseScalarField<string | null>;
};

export type AiLeaseExtraction = {
  fixture_id: string;
  synthetic: true;
  document_meta: {
    title: string;
    language: 'he' | 'en' | 'he-en';
    page_count: number;
    stand_in_file: string;
  };
  tenant_hint: {
    display_name: string;
    fake_id_number?: string;
    fake_phone?: string;
  };
  fields: AiLeaseExtractionFields;
};

/** Lease columns we may reconcile against (no DB access in pilot). */
export type AiLeaseExistingLeaseSnapshot = {
  id: string;
  start_date?: string;
  end_date?: string;
  monthly_rent?: number;
  deposit?: number;
  include_vat?: boolean | null;
  vat_rate?: number | null;
  monthly_rent_includes_vat?: boolean | null;
};

export type AiLeaseReconcileFieldKey =
  | 'start_date'
  | 'end_date'
  | 'monthly_rent'
  | 'deposit'
  | 'include_vat'
  | 'vat_rate'
  | 'monthly_rent_includes_vat';

export type AiLeaseDiffStatus =
  | 'unchanged'
  | 'proposed_change'
  | 'extracted_only'
  | 'missing_in_extraction';

export type AiLeaseFieldDiff = {
  field: AiLeaseReconcileFieldKey;
  status: AiLeaseDiffStatus;
  existingValue: unknown;
  extractedValue: unknown;
  source_page?: number;
  confidence?: number;
  /** reconcileDiff always emits false; only explicit user action may set true before apply. */
  humanApprove: boolean;
  /** When true, UI/backend must block apply (historical VAT / rent ledger rules). */
  applyBlocked: boolean;
  applyBlockedReason?: 'historical_vat' | 'missing_extracted_value';
};

export type AiLeaseReconcileResult = {
  fixture_id: string;
  lease_id: string;
  items: AiLeaseFieldDiff[];
  /** Summary for UI; no automatic writes. */
  hasProposedChanges: boolean;
};