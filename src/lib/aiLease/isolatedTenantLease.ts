import type { AiLeaseExtraction } from './types';
import type { AiLeaseCatalogTenant } from './mockMatchCatalog';

export type IsolatedContactDiff = {
  field: 'phone' | 'email' | 'address' | 'company_number' | 'id_number';
  existing: string | null;
  extracted: string | null;
  status: 'unchanged' | 'proposed' | 'missing';
};

export type IsolatedTenantCard = {
  display_name: string;
  company_name: string | null;
  company_number: string | null;
  id_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  landlord_name: string | null;
  signatory_name: string | null;
  guarantor_name: string | null;
  property_address: string | null;
  unit_number: string | null;
};

const CONTACT_KEYS: IsolatedContactDiff['field'][] = ['phone', 'email', 'address', 'company_number', 'id_number'];

function extractedContact(extraction: AiLeaseExtraction, field: IsolatedContactDiff['field']): string | null {
  if (field === 'phone') return extraction.tenant_hint.phone ?? extraction.tenant_hint.fake_phone ?? null;
  if (field === 'email') return extraction.tenant_hint.email ?? null;
  if (field === 'address') return extraction.tenant_hint.address ?? null;
  if (field === 'company_number') return extraction.tenant_hint.company_number ?? null;
  return extraction.tenant_hint.id_number ?? extraction.tenant_hint.fake_id_number ?? null;
}

function existingContact(tenant: AiLeaseCatalogTenant, field: IsolatedContactDiff['field']): string | null {
  if (field === 'phone') return tenant.phone ?? tenant.mobile ?? null;
  if (field === 'email') return tenant.email ?? null;
  if (field === 'address') return null;
  if (field === 'company_number') return tenant.company_number ?? null;
  return tenant.id_number ?? null;
}

/** Compare existing contacts to extracted values. Never auto-overwrites. */
export function compareTenantContacts(
  tenant: AiLeaseCatalogTenant,
  extraction: AiLeaseExtraction,
): IsolatedContactDiff[] {
  return CONTACT_KEYS.map((field) => {
    const existing = existingContact(tenant, field);
    const extracted = extractedContact(extraction, field);
    if (!extracted) return { field, existing, extracted, status: 'missing' as const };
    if (existing && existing.replace(/\s+/g, '') === extracted.replace(/\s+/g, '')) {
      return { field, existing, extracted, status: 'unchanged' as const };
    }
    return { field, existing, extracted, status: 'proposed' as const };
  });
}

export function buildIsolatedTenantCard(extraction: AiLeaseExtraction): IsolatedTenantCard {
  const hint = extraction.tenant_hint;
  return {
    display_name: hint.display_name,
    company_name: hint.company_name ?? null,
    company_number: hint.company_number ?? null,
    id_number: hint.id_number ?? hint.fake_id_number ?? null,
    phone: hint.phone ?? hint.fake_phone ?? hint.extra_phone ?? null,
    email: hint.email ?? null,
    address: hint.address ?? null,
    landlord_name: extraction.fields.landlord_name?.value ?? null,
    signatory_name: extraction.fields.signatory_name?.value ?? null,
    guarantor_name: extraction.fields.guarantor_name?.value ?? null,
    property_address: extraction.fields.property_address?.value ?? null,
    unit_number: extraction.fields.unit_number?.value ?? null,
  };
}

export function buildIsolatedLeasePayload(extraction: AiLeaseExtraction, tenantLabel?: string | null, unitLabel?: string | null) {
  return {
    tenant: tenantLabel ?? extraction.tenant_hint.display_name,
    unit: unitLabel ?? extraction.fields.unit_number?.value ?? null,
    start_date: extraction.fields.start_date?.value ?? null,
    end_date: extraction.fields.end_date?.value ?? null,
    monthly_rent: extraction.fields.monthly_rent?.value ?? null,
    deposit: extraction.fields.deposit?.value ?? null,
    vat_rate: extraction.fields.vat_rate?.value ?? null,
    guarantee_amount: extraction.fields.guarantee_amount?.value ?? null,
    renewal_options: extraction.fields.renewal_options?.value ?? null,
    notice_period_days: extraction.fields.notice_period_days?.value ?? null,
    payment_terms: extraction.fields.payment_terms?.value ?? null,
    indexation: extraction.fields.indexation?.value ?? null,
    rent_schedule: extraction.fields.rent_schedule?.value ?? null,
    addenda_notes: extraction.fields.addenda_notes?.value ?? null,
    insurance_notes: extraction.fields.insurance_notes?.value ?? null,
    guarantee_expiry: extraction.fields.guarantee_expiry?.value ?? null,
    parking_notes: extraction.fields.parking_notes?.value ?? null,
    handover_date: extraction.fields.handover_date?.value ?? null,
    source: 'isolated-lease-import',
  };
}
