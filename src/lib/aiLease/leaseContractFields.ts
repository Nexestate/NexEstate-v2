import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import type { IsolatedLeaseRow } from './isolatedAtomicSave';
import type { ApprovedImportField } from './documentUnderstanding/atomicImportPlan';

export type LeaseContractTerms = {
  payment_frequency?: string | null;
  payment_day?: number | null;
  index_linked?: boolean | null;
  index_base?: number | null;
  indexation_notes?: string | null;
  rent_increase_type?: string | null;
  rent_increase_value?: number | null;
  rent_increase_frequency?: string | null;
  security_deposit_type?: string | null;
  security_deposit_amount?: number | null;
  security_deposit_details?: string | null;
  security_check_amount?: number | null;
  security_check_details?: string | null;
  special_terms?: string | null;
  notice_period_days?: number | null;
  rent_schedule?: string | null;
  renewal_options?: string | null;
  option_conditions?: string | null;
  net_area_sqm?: number | null;
  shared_area_sqm?: number | null;
  rent_per_sqm?: number | null;
  addenda_notes?: string | null;
  guarantee_amount?: number | null;
  guarantee_terms?: string | null;
  personal_guarantee?: string | null;
  guarantor_name?: string | null;
  management_fee?: number | null;
  extra_payments?: number | null;
  arnona?: number | null;
  utilities_notes?: string | null;
  maintenance_terms?: string | null;
  annex_effective_date?: string | null;
};

export const LEASE_CONTRACT_FIELD_CATALOG: Array<{
  key: keyof LeaseContractTerms;
  source: string;
  storage: string;
  displayHe: string;
}> = [
  { key: 'guarantee_amount', source: 'guarantee_amount / promissory_note', storage: 'leases.security_deposit_amount + terms', displayHe: 'ערבות' },
  { key: 'security_deposit_amount', source: 'deposit', storage: 'leases.deposit / security_deposit_amount', displayHe: 'פיקדון' },
  { key: 'index_linked', source: 'indexation', storage: 'leases.index_linked + terms', displayHe: 'הצמדה למדד' },
  { key: 'rent_increase_type', source: 'indexation / discounts', storage: 'leases.rent_increase_*', displayHe: 'העלאת דמי שכירות' },
  { key: 'rent_schedule', source: 'rent_schedule / payment_terms', storage: 'leases.terms', displayHe: 'לוח תשלומים' },
  { key: 'payment_frequency', source: 'payment_frequency', storage: 'leases.payment_frequency', displayHe: 'תדירות תשלום' },
  { key: 'renewal_options', source: 'renewal_options', storage: 'leases.terms', displayHe: 'תקופות אופציה' },
  { key: 'option_conditions', source: 'option_conditions', storage: 'leases.terms', displayHe: 'הארכות' },
  { key: 'notice_period_days', source: 'notice_period_days', storage: 'leases.notice_period_days', displayHe: 'הודעה מוקדמת' },
  { key: 'net_area_sqm', source: 'net_area_sqm', storage: 'property_units.area_sqm + terms', displayHe: 'שטח נטו' },
  { key: 'shared_area_sqm', source: 'shared_area_sqm', storage: 'leases.terms', displayHe: 'שטחים משותפים' },
  { key: 'rent_per_sqm', source: 'rent_per_sqm', storage: 'leases.terms', displayHe: 'מחיר למ״ר' },
  { key: 'special_terms', source: 'special_terms', storage: 'leases.special_terms', displayHe: 'תנאים מיוחדים' },
  { key: 'addenda_notes', source: 'addenda_notes', storage: 'leases.terms / documents', displayHe: 'נספחים' },
  { key: 'utilities_notes', source: 'utilities_notes / arnona / management_fee', storage: 'leases.terms', displayHe: 'תשלומים נלווים' },
];

function money(fields: AiLeaseExtractionFields, key: keyof AiLeaseExtractionFields): number | null {
  const field = fields[key] as { value?: number | null } | undefined;
  return typeof field?.value === 'number' ? field.value : null;
}

function scalar<T>(fields: AiLeaseExtractionFields, key: keyof AiLeaseExtractionFields): T | null {
  const field = fields[key] as { value?: T | null } | undefined;
  return (field?.value ?? null) as T | null;
}

function text(fields: AiLeaseExtractionFields, key: keyof AiLeaseExtractionFields): string | null {
  const value = scalar<string | number>(fields, key);
  if (value == null || value === '') return null;
  return String(value);
}

/** Maps extracted contract fields. Missing document values stay null and never invent data. */
export function extractLeaseContractTerms(extraction: AiLeaseExtraction | undefined): LeaseContractTerms {
  if (!extraction) return {};
  const fields = extraction.fields;
  const indexation = fields.indexation?.value ?? null;
  const deposit = money(fields, 'deposit');
  const guarantee = money(fields, 'guarantee_amount') ?? money(fields, 'promissory_note');
  return {
    payment_frequency: text(fields, 'payment_frequency'),
    payment_day: scalar<number>(fields, 'payment_day'),
    index_linked: indexation ? indexation.type === 'cpi' || indexation.type === 'fixed' : null,
    index_base: (() => {
      const raw = text(fields, 'index_base');
      if (!raw) return null;
      const parsed = Number(raw.replace(/[^\d.]/g, ''));
      return Number.isFinite(parsed) ? parsed : null;
    })(),
    indexation_notes: indexation?.notes ?? (indexation?.type ? String(indexation.type) : null),
    rent_increase_type: indexation?.type && indexation.type !== 'unknown' ? indexation.type : text(fields, 'discounts'),
    rent_increase_value: indexation?.frequency_months ?? null,
    rent_increase_frequency: indexation?.frequency_months ? `${indexation.frequency_months}_months` : null,
    security_deposit_type: deposit != null ? 'deposit' : guarantee != null ? 'guarantee' : null,
    security_deposit_amount: deposit ?? guarantee,
    security_deposit_details: text(fields, 'guarantee_terms'),
    security_check_amount: money(fields, 'promissory_note'),
    security_check_details: text(fields, 'personal_guarantee'),
    special_terms: text(fields, 'special_terms'),
    notice_period_days: scalar<number>(fields, 'notice_period_days'),
    rent_schedule: text(fields, 'rent_schedule') ?? text(fields, 'payment_terms'),
    renewal_options: text(fields, 'renewal_options'),
    option_conditions: text(fields, 'option_conditions'),
    net_area_sqm: scalar<number>(fields, 'net_area_sqm'),
    shared_area_sqm: scalar<number>(fields, 'shared_area_sqm'),
    rent_per_sqm: money(fields, 'rent_per_sqm'),
    addenda_notes: text(fields, 'addenda_notes'),
    guarantee_amount: guarantee,
    guarantee_terms: text(fields, 'guarantee_terms'),
    personal_guarantee: text(fields, 'personal_guarantee'),
    guarantor_name: text(fields, 'guarantor_name'),
    management_fee: money(fields, 'management_fee'),
    extra_payments: money(fields, 'extra_payments'),
    arnona: money(fields, 'arnona'),
    utilities_notes: text(fields, 'utilities_notes'),
    maintenance_terms: text(fields, 'maintenance_terms'),
    annex_effective_date: text(fields, 'annex_effective_date'),
  };
}

export function leaseContractApprovedFields(terms: LeaseContractTerms): ApprovedImportField[] {
  return Object.entries(terms).map(([key, documentValue]) => ({
    key: `lease.${key}`,
    approved: true,
    documentValue,
    foundInDocument: documentValue != null && documentValue !== '',
  }));
}

export function applyLeaseContractTerms(lease: IsolatedLeaseRow, writes: Record<string, unknown> | null): IsolatedLeaseRow {
  if (!writes) return lease;
  const nextTerms: LeaseContractTerms = { ...(lease.contractTerms ?? {}) };
  for (const [key, value] of Object.entries(writes)) {
    if (!(key in (lease.contractTerms ?? {})) && !(key in nextTerms) && !LEASE_CONTRACT_FIELD_CATALOG.some((row) => row.key === key) && ![
      'payment_frequency',
      'payment_day',
      'index_linked',
      'index_base',
      'indexation_notes',
      'rent_increase_type',
      'rent_increase_value',
      'rent_increase_frequency',
      'security_deposit_type',
      'security_deposit_amount',
      'security_deposit_details',
      'security_check_amount',
      'security_check_details',
      'special_terms',
      'notice_period_days',
      'rent_schedule',
      'renewal_options',
      'option_conditions',
      'net_area_sqm',
      'shared_area_sqm',
      'rent_per_sqm',
      'addenda_notes',
      'guarantee_amount',
      'guarantee_terms',
      'personal_guarantee',
      'guarantor_name',
      'management_fee',
      'extra_payments',
      'arnona',
      'utilities_notes',
      'maintenance_terms',
      'annex_effective_date',
    ].includes(key)) {
      continue;
    }
    if (value == null || value === '') continue;
    (nextTerms as Record<string, unknown>)[key] = value;
  }
  return { ...lease, contractTerms: nextTerms };
}

export function leaseContractTermsToDbPatch(terms: LeaseContractTerms | undefined): Record<string, unknown> {
  if (!terms) return {};
  const patch: Record<string, unknown> = {};
  const assign = (column: string, value: unknown) => {
    if (value == null || value === '') return;
    patch[column] = value;
  };
  assign('payment_frequency', terms.payment_frequency);
  assign('payment_day', terms.payment_day);
  assign('index_linked', terms.index_linked);
  assign('index_base', terms.index_base);
  assign('rent_increase_type', terms.rent_increase_type);
  assign('rent_increase_value', terms.rent_increase_value);
  assign('rent_increase_frequency', terms.rent_increase_frequency);
  assign('security_deposit_type', terms.security_deposit_type);
  assign('security_deposit_amount', terms.security_deposit_amount);
  assign('security_deposit_details', terms.security_deposit_details);
  assign('security_check_amount', terms.security_check_amount);
  assign('security_check_details', terms.security_check_details);
  assign('special_terms', terms.special_terms);
  assign('notice_period_days', terms.notice_period_days);
  const jsonbTerms = {
    rent_schedule: terms.rent_schedule ?? null,
    renewal_options: terms.renewal_options ?? null,
    option_conditions: terms.option_conditions ?? null,
    net_area_sqm: terms.net_area_sqm ?? null,
    shared_area_sqm: terms.shared_area_sqm ?? null,
    rent_per_sqm: terms.rent_per_sqm ?? null,
    addenda_notes: terms.addenda_notes ?? null,
    guarantee_amount: terms.guarantee_amount ?? null,
    guarantee_terms: terms.guarantee_terms ?? null,
    personal_guarantee: terms.personal_guarantee ?? null,
    guarantor_name: terms.guarantor_name ?? null,
    management_fee: terms.management_fee ?? null,
    extra_payments: terms.extra_payments ?? null,
    arnona: terms.arnona ?? null,
    utilities_notes: terms.utilities_notes ?? null,
    maintenance_terms: terms.maintenance_terms ?? null,
    annex_effective_date: terms.annex_effective_date ?? null,
    indexation_notes: terms.indexation_notes ?? null,
  };
  if (Object.values(jsonbTerms).some((value) => value != null && value !== '')) {
    patch.terms = jsonbTerms;
  }
  return patch;
}

export function leaseContractDisplayRows(terms: LeaseContractTerms | Record<string, unknown> | null | undefined): Array<{
  label: string;
  value: string;
}> {
  if (!terms) return [];
  const rows: Array<{ label: string; value: string }> = [];
  for (const field of LEASE_CONTRACT_FIELD_CATALOG) {
    const value = (terms as Record<string, unknown>)[field.key];
    if (value == null || value === '') continue;
    rows.push({ label: field.displayHe, value: String(value) });
  }
  return rows;
}
