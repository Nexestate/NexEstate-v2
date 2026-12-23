import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';

export type AiLeaseValidationIssue = {
  path: string;
  message: string;
};

export type AiLeaseValidationResult =
  | { ok: true; data: AiLeaseExtraction }
  | { ok: false; issues: AiLeaseValidationIssue[] };

const FIXTURE_ID_RE = /^(synthetic-lease-[a-z0-9-]+|local-[a-z0-9-]+)$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function pushConfidence(
  issues: AiLeaseValidationIssue[],
  prefix: string,
  confidence: unknown,
): void {
  if (typeof confidence !== 'number' || confidence < 0 || confidence > 1) {
    issues.push({ path: `${prefix}.confidence`, message: 'confidence must be 0..1' });
  }
}

function pushSourcePage(
  issues: AiLeaseValidationIssue[],
  prefix: string,
  sourcePage: unknown,
): void {
  if (typeof sourcePage !== 'number' || !Number.isInteger(sourcePage) || sourcePage < 1) {
    issues.push({ path: `${prefix}.source_page`, message: 'source_page must be integer >= 1' });
  }
}

function validateProvenance(
  issues: AiLeaseValidationIssue[],
  prefix: string,
  node: Record<string, unknown>,
): void {
  pushSourcePage(issues, prefix, node.source_page);
  pushConfidence(issues, prefix, node.confidence);
}

function validateMoneyField(
  issues: AiLeaseValidationIssue[],
  key: string,
  node: unknown,
): void {
  if (!isRecord(node)) {
    issues.push({ path: `fields.${key}`, message: 'expected object' });
    return;
  }
  validateProvenance(issues, `fields.${key}`, node);
  if (node.currency !== 'ILS') {
    issues.push({ path: `fields.${key}.currency`, message: 'currency must be ILS' });
  }
  if (node.value !== null && typeof node.value !== 'number') {
    issues.push({ path: `fields.${key}.value`, message: 'value must be number or null' });
  }
}

function validateScalarField(
  issues: AiLeaseValidationIssue[],
  key: string,
  node: unknown,
  allow: (v: unknown) => boolean,
): void {
  if (!isRecord(node)) {
    issues.push({ path: `fields.${key}`, message: 'expected object' });
    return;
  }
  validateProvenance(issues, `fields.${key}`, node);
  if (!allow(node.value)) {
    issues.push({ path: `fields.${key}.value`, message: 'invalid value type' });
  }
}

function validateDateField(issues: AiLeaseValidationIssue[], key: string, node: unknown): void {
  validateScalarField(issues, key, node, (v) => {
    if (v === null) return true;
    return typeof v === 'string' && ISO_DATE_RE.test(v);
  });
}

function validateFields(issues: AiLeaseValidationIssue[], fields: unknown): fields is AiLeaseExtractionFields {
  if (!isRecord(fields)) {
    issues.push({ path: 'fields', message: 'fields must be an object' });
    return false;
  }
  const allowed = new Set([
    'start_date',
    'end_date',
    'signature_date',
    'monthly_rent',
    'deposit',
    'include_vat',
    'vat_rate',
    'monthly_rent_includes_vat',
    'vat_display',
    'indexation',
    'renewal_options',
    'notice_period_days',
    'special_terms',
    'management_fee',
    'guarantee_amount',
    'extra_payments',
    'arnona',
    'rent_per_sqm',
    'rent_schedule',
    'addenda_notes',
    'cadastral_gush',
    'cadastral_plots',
    'property_address',
    'unit_number',
    'floor',
    'net_area_sqm',
    'gross_area_sqm',
    'shared_area_sqm',
    'shared_area_percent',
    'lease_purpose',
    'payment_terms',
    'landlord_name',
    'guarantor_name',
    'signatory_name',
    'handover_date',
    'rent_area_sqm',
    'parking_notes',
    'storage_notes',
    'insurance_notes',
    'insurance_expiry',
    'guarantee_expiry',
    'promissory_note',
    'late_interest',
    'utilities_notes',
    'landlord_company_number',
    'annual_rent',
    'property_city',
    'building_name',
    'landlord_phone',
    'landlord_email',
    'landlord_address',
    'payment_day',
    'payment_frequency',
    'grace_period',
    'personal_guarantee',
    'option_conditions',
    'early_exit_terms',
    'maintenance_terms',
    'annex_effective_date',
    'option_notice_deadline',
    'renewal_deadline',
    'lease_duration',
    'index_base',
    'discounts',
    'special_payment_dates',
    'guarantee_terms',
    'insurance_certificate_deadline',
    'party_liability',
    'evacuation_terms',
    'usage_restrictions',
    'tracking_obligations',
    'landlord_contact_name',
    'landlord_signatory_name',
  ]);
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) {
      issues.push({ path: `fields.${key}`, message: 'unknown field key' });
    }
  }
  if ('start_date' in fields) validateDateField(issues, 'start_date', fields.start_date);
  if ('end_date' in fields) validateDateField(issues, 'end_date', fields.end_date);
  if ('signature_date' in fields) validateDateField(issues, 'signature_date', fields.signature_date);
  if ('handover_date' in fields) validateDateField(issues, 'handover_date', fields.handover_date);
  if ('insurance_expiry' in fields) validateDateField(issues, 'insurance_expiry', fields.insurance_expiry);
  if ('guarantee_expiry' in fields) validateDateField(issues, 'guarantee_expiry', fields.guarantee_expiry);
  if ('annex_effective_date' in fields) validateDateField(issues, 'annex_effective_date', fields.annex_effective_date);
  if ('option_notice_deadline' in fields) validateDateField(issues, 'option_notice_deadline', fields.option_notice_deadline);
  if ('renewal_deadline' in fields) validateDateField(issues, 'renewal_deadline', fields.renewal_deadline);
  if ('insurance_certificate_deadline' in fields) {
    validateDateField(issues, 'insurance_certificate_deadline', fields.insurance_certificate_deadline);
  }
  if ('monthly_rent' in fields) validateMoneyField(issues, 'monthly_rent', fields.monthly_rent);
  if ('annual_rent' in fields) validateMoneyField(issues, 'annual_rent', fields.annual_rent);
  if ('deposit' in fields) validateMoneyField(issues, 'deposit', fields.deposit);
  if ('management_fee' in fields) validateMoneyField(issues, 'management_fee', fields.management_fee);
  if ('guarantee_amount' in fields) validateMoneyField(issues, 'guarantee_amount', fields.guarantee_amount);
  if ('extra_payments' in fields) validateMoneyField(issues, 'extra_payments', fields.extra_payments);
  if ('arnona' in fields) validateMoneyField(issues, 'arnona', fields.arnona);
  if ('rent_per_sqm' in fields) validateMoneyField(issues, 'rent_per_sqm', fields.rent_per_sqm);
  if ('promissory_note' in fields) validateMoneyField(issues, 'promissory_note', fields.promissory_note);
  if ('include_vat' in fields) {
    validateScalarField(issues, 'include_vat', fields.include_vat, (v) => v === null || typeof v === 'boolean');
  }
  if ('vat_display' in fields) {
    validateScalarField(issues, 'vat_display', fields.vat_display, (v) => v === null || typeof v === 'string');
  }
  if ('vat_rate' in fields) {
    validateScalarField(issues, 'vat_rate', fields.vat_rate, (v) => {
      if ( v === null) return true;
      return typeof v === 'number' && v >= 0 && v <= 1;
    });
  }
  if ('monthly_rent_includes_vat' in fields) {
    validateScalarField(
      issues,
      'monthly_rent_includes_vat',
      fields.monthly_rent_includes_vat,
      (v) => v === null || typeof v === 'boolean',
    );
  }
  if ('notice_period_days' in fields) {
    validateScalarField(issues, 'notice_period_days', fields.notice_period_days, (v) => {
      if (v === null) return true;
      return typeof v === 'number' && Number.isInteger(v);
    });
  }
  for (const textKey of [
    'renewal_options',
    'special_terms',
    'rent_schedule',
    'addenda_notes',
    'cadastral_gush',
    'cadastral_plots',
    'property_address',
    'unit_number',
    'lease_purpose',
    'payment_terms',
    'landlord_name',
    'guarantor_name',
    'signatory_name',
    'parking_notes',
    'storage_notes',
    'insurance_notes',
    'late_interest',
    'utilities_notes',
    'landlord_company_number',
    'property_city',
    'building_name',
    'landlord_phone',
    'landlord_email',
    'landlord_address',
    'payment_frequency',
    'grace_period',
    'personal_guarantee',
    'option_conditions',
    'early_exit_terms',
    'maintenance_terms',
    'lease_duration',
    'index_base',
    'discounts',
    'special_payment_dates',
    'guarantee_terms',
    'party_liability',
    'evacuation_terms',
    'usage_restrictions',
    'tracking_obligations',
    'landlord_contact_name',
    'landlord_signatory_name',
  ] as const) {
    if (textKey in fields) {
      validateScalarField(issues, textKey, fields[textKey], (v) => v === null || typeof v === 'string');
    }
  }
  for (const numKey of ['floor', 'net_area_sqm', 'gross_area_sqm', 'shared_area_sqm', 'shared_area_percent', 'rent_area_sqm', 'payment_day'] as const) {
    if (numKey in fields) {
      validateScalarField(issues, numKey, fields[numKey], (v) => v === null || typeof v === 'number');
    }
  }
  if ('indexation' in fields) {
    const node = fields.indexation;
    if (!isRecord(node)) {
      issues.push({ path: 'fields.indexation', message: 'expected object' });
    } else {
      validateProvenance(issues, 'fields.indexation', node);
      if (node.value !== null && !isRecord(node.value)) {
        issues.push({ path: 'fields.indexation.value', message: 'expected object or null' });
      }
    }
  }
  return issues.length === 0;
}

/**
 * Lightweight structural validation aligned with docs/ai-lease/extraction-schema.json.
 * Does not invent or default missing field values.
 */
export function validateAiLeaseExtraction(input: unknown): AiLeaseValidationResult {
  const issues: AiLeaseValidationIssue[] = [];
  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: '$', message: 'root must be an object' }] };
  }
  if (typeof input.fixture_id !== 'string' || !FIXTURE_ID_RE.test(input.fixture_id)) {
    issues.push({ path: 'fixture_id', message: 'invalid fixture_id' });
  }
  if (input.synthetic !== true && input.synthetic !== false) {
    issues.push({ path: 'synthetic', message: 'synthetic must be boolean' });
  }
  if (!isRecord(input.document_meta)) {
    issues.push({ path: 'document_meta', message: 'document_meta required' });
  } else {
    const dm = input.document_meta;
    if (typeof dm.title !== 'string' || dm.title.length < 3) {
      issues.push({ path: 'document_meta.title', message: 'title required' });
    }
    if (dm.language !== 'he' && dm.language !== 'en' && dm.language !== 'he-en') {
      issues.push({ path: 'document_meta.language', message: 'invalid language' });
    }
    if (typeof dm.page_count !== 'number' || dm.page_count < 1) {
      issues.push({ path: 'document_meta.page_count', message: 'page_count must be >= 1' });
    }
    if (typeof dm.stand_in_file !== 'string') {
      issues.push({ path: 'document_meta.stand_in_file', message: 'stand_in_file required' });
    }
  }
  if (!isRecord(input.tenant_hint) || typeof input.tenant_hint.display_name !== 'string') {
    issues.push({ path: 'tenant_hint.display_name', message: 'tenant_hint.display_name required' });
  }
  if (!validateFields(issues, input.fields)) {
    return { ok: false, issues };
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, data: input as AiLeaseExtraction };
}