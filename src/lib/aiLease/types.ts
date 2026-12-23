/** Per-field provenance from document extraction (synthetic pilot). */
export type AiLeaseFieldProvenance = {
  source_page: number;
  confidence: number;
  source_snippet?: string;
  /** Numbered clause in the document, e.g. 7.2. */
  source_clause?: string;
  original_value?: unknown;
  approved_value?: unknown;
  value_kind?: 'extracted' | 'inferred' | 'corrected';
  correction_history?: Array<{ at: string; value: unknown }>;
  /** Kept from an earlier scan/parse because the latest pass did not find it. */
  retained_from?: 'prior_scan' | 'prior_parse';
  /** Disagreeing values from other passes — shown for review, never auto-applied. */
  alternate_values?: unknown[];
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
  signature_date?: AiLeaseScalarField<string | null>;
  monthly_rent?: AiLeaseMoneyField;
  deposit?: AiLeaseMoneyField;
  include_vat?: AiLeaseScalarField<boolean | null>;
  vat_rate?: AiLeaseScalarField<number | null>;
  monthly_rent_includes_vat?: AiLeaseScalarField<boolean | null>;
  /** Human-readable VAT basis when boolean alone is ambiguous. */
  vat_display?: AiLeaseScalarField<string | null>;
  indexation?: AiLeaseIndexationField;
  renewal_options?: AiLeaseScalarField<string | null>;
  notice_period_days?: AiLeaseScalarField<number | null>;
  special_terms?: AiLeaseScalarField<string | null>;
  management_fee?: AiLeaseMoneyField;
  guarantee_amount?: AiLeaseMoneyField;
  extra_payments?: AiLeaseMoneyField;
  arnona?: AiLeaseMoneyField;
  rent_per_sqm?: AiLeaseMoneyField;
  rent_schedule?: AiLeaseScalarField<string | null>;
  addenda_notes?: AiLeaseScalarField<string | null>;
  /** מספר גוש — מטא-דאטה משפטית, לא סכום כספי. */
  cadastral_gush?: AiLeaseScalarField<string | null>;
  /** חלקות (מופרדות בפסיקים) */
  cadastral_plots?: AiLeaseScalarField<string | null>;
  property_address?: AiLeaseScalarField<string | null>;
  unit_number?: AiLeaseScalarField<string | null>;
  floor?: AiLeaseScalarField<number | null>;
  net_area_sqm?: AiLeaseScalarField<number | null>;
  gross_area_sqm?: AiLeaseScalarField<number | null>;
  shared_area_sqm?: AiLeaseScalarField<number | null>;
  /** Explicit shared-area loading percent from the contract, e.g. 15. */
  shared_area_percent?: AiLeaseScalarField<number | null>;
  lease_purpose?: AiLeaseScalarField<string | null>;
  payment_terms?: AiLeaseScalarField<string | null>;
  landlord_name?: AiLeaseScalarField<string | null>;
  guarantor_name?: AiLeaseScalarField<string | null>;
  signatory_name?: AiLeaseScalarField<string | null>;
  handover_date?: AiLeaseScalarField<string | null>;
  rent_area_sqm?: AiLeaseScalarField<number | null>;
  parking_notes?: AiLeaseScalarField<string | null>;
  storage_notes?: AiLeaseScalarField<string | null>;
  insurance_notes?: AiLeaseScalarField<string | null>;
  insurance_expiry?: AiLeaseScalarField<string | null>;
  guarantee_expiry?: AiLeaseScalarField<string | null>;
  promissory_note?: AiLeaseMoneyField;
  late_interest?: AiLeaseScalarField<string | null>;
  utilities_notes?: AiLeaseScalarField<string | null>;
  landlord_company_number?: AiLeaseScalarField<string | null>;
  annual_rent?: AiLeaseMoneyField;
  property_city?: AiLeaseScalarField<string | null>;
  building_name?: AiLeaseScalarField<string | null>;
  landlord_phone?: AiLeaseScalarField<string | null>;
  landlord_email?: AiLeaseScalarField<string | null>;
  landlord_address?: AiLeaseScalarField<string | null>;
  payment_day?: AiLeaseScalarField<number | null>;
  payment_frequency?: AiLeaseScalarField<string | null>;
  grace_period?: AiLeaseScalarField<string | null>;
  personal_guarantee?: AiLeaseScalarField<string | null>;
  option_conditions?: AiLeaseScalarField<string | null>;
  early_exit_terms?: AiLeaseScalarField<string | null>;
  maintenance_terms?: AiLeaseScalarField<string | null>;
  annex_effective_date?: AiLeaseScalarField<string | null>;
  option_notice_deadline?: AiLeaseScalarField<string | null>;
  renewal_deadline?: AiLeaseScalarField<string | null>;
  lease_duration?: AiLeaseScalarField<string | null>;
  index_base?: AiLeaseScalarField<string | null>;
  discounts?: AiLeaseScalarField<string | null>;
  special_payment_dates?: AiLeaseScalarField<string | null>;
  guarantee_terms?: AiLeaseScalarField<string | null>;
  insurance_certificate_deadline?: AiLeaseScalarField<string | null>;
  party_liability?: AiLeaseScalarField<string | null>;
  evacuation_terms?: AiLeaseScalarField<string | null>;
  usage_restrictions?: AiLeaseScalarField<string | null>;
  tracking_obligations?: AiLeaseScalarField<string | null>;
  landlord_contact_name?: AiLeaseScalarField<string | null>;
  landlord_signatory_name?: AiLeaseScalarField<string | null>;
};

export type AiLeaseDocumentVersionMeta = {
  document_role: 'primary' | 'addendum' | 'amendment';
  revision: number;
  parent_queue_item_id?: string | null;
  label: string;
};

export type AiLeaseQueueStatus =
  | 'queued'
  | 'processing'
  | 'ready'
  | 'error'
  | 'duplicate_blocked';

export type AiLeaseAttachmentStub = {
  id: string;
  file_name: string;
  document_role: AiLeaseDocumentVersionMeta['document_role'];
  revision: number;
  linked_lease_id: string | null;
  /** DB insert disabled until Production wave #149 */
  persist_enabled: false;
};

export type AiLeaseMatchRefs = {
  property_id: string | null;
  property_label: string | null;
  unit_id: string | null;
  unit_label: string | null;
  tenant_id: string | null;
  tenant_label: string | null;
  lease_id: string | null;
  lease_label: string | null;
  create_tenant?: boolean;
  create_unit?: boolean;
  /** Extra units when the lease covers more than one unit. */
  additional_unit_ids?: string[];
  /** Agreed end date for the previous tenancy. Never applied without explicit approval. */
  agreed_end_date?: string | null;
  agreed_end_approved?: boolean;
};

export type AiLeaseFieldDecisionState = 'pending' | 'approved' | 'rejected';

export type AiLeaseExtendedFieldKey =
  | 'indexation'
  | 'renewal_options'
  | 'notice_period_days'
  | 'special_terms'
  | 'management_fee'
  | 'guarantee_amount'
  | 'extra_payments'
  | 'rent_schedule'
  | 'addenda_notes'
  | 'arnona'
  | 'rent_per_sqm'
  | 'payment_terms'
  | 'lease_purpose'
  | 'insurance_notes'
  | 'parking_notes'
  | 'late_interest'
  | 'utilities_notes';

export type AiLeaseTenantHint = {
  display_name: string;
  fake_id_number?: string;
  fake_phone?: string;
  company_name?: string;
  company_number?: string;
  id_number?: string;
  phone?: string;
  extra_phone?: string;
  email?: string;
  address?: string;
  business_address?: string;
  contact_name?: string;
  signatory_name?: string;
  signatory_id_number?: string;
};

export type AiLeaseExtraction = {
  fixture_id: string;
  synthetic: boolean;
  document_meta: {
    title: string;
    language: 'he' | 'en' | 'he-en';
    page_count: number;
    stand_in_file: string;
    /** Date token parsed from upload filename only — not verified from contract body. */
    upload_filename_date_hint?: string | null;
    /** Parser pipeline generation; used to refresh extractions from cached OCR text. */
    extraction_pipeline_version?: number;
    /** Tenant hint keys corrected manually — preserved across re-parse. */
    manual_tenant_hint_keys?: string[];
    /** Values that disagreed between scans/parses; require explicit user choice. */
    field_conflicts?: Array<{
      key: string;
      prior: string;
      fresh: string;
      kept: 'prior' | 'fresh';
      origin: 'rescan' | 'reparse';
    }>;
  };
  tenant_hint: AiLeaseTenantHint;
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
