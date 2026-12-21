import type { AiLeaseMatchCatalog } from './liveMatchCatalog';
import type { AiLeaseMatchRefs, AiLeaseExtractionFields } from './types';
import { formatIncludeVatForUser } from '../vatPresentation';
import { formatIsoDateHe } from './leaseImportDisplayFormat';
import { formatVatRatePercentHe } from '../vatRates';
import { preservesActiveLeasePeriod, type LeaseImportOperationKind } from './leaseImportOperationKind';

export type CatalogPrefillSlice = {
  tenant?: ReturnType<typeof pickTenant>;
  unit?: ReturnType<typeof pickUnit>;
  property?: ReturnType<typeof pickProperty>;
  lease?: ReturnType<typeof pickLease>;
};

function pickTenant(catalog: AiLeaseMatchCatalog, refs: AiLeaseMatchRefs) {
  if (!refs.tenant_id) return undefined;
  return catalog.tenants.find((t) => t.id === refs.tenant_id);
}

function pickUnit(catalog: AiLeaseMatchCatalog, refs: AiLeaseMatchRefs) {
  if (!refs.unit_id) return undefined;
  return catalog.units.find((u) => u.id === refs.unit_id);
}

function pickProperty(catalog: AiLeaseMatchCatalog, refs: AiLeaseMatchRefs) {
  if (!refs.property_id) return undefined;
  return catalog.properties.find((p) => p.id === refs.property_id);
}

function pickLease(catalog: AiLeaseMatchCatalog, refs: AiLeaseMatchRefs) {
  if (!refs.lease_id) return undefined;
  return catalog.leases.find((l) => l.id === refs.lease_id);
}

export function buildCatalogPrefillSlice(
  catalog: AiLeaseMatchCatalog | null,
  refs: AiLeaseMatchRefs | null,
): CatalogPrefillSlice {
  if (!catalog || !refs) return {};
  return {
    tenant: pickTenant(catalog, refs),
    unit: pickUnit(catalog, refs),
    property: pickProperty(catalog, refs),
    lease: pickLease(catalog, refs),
  };
}

/** System-sourced values from selected catalog records (not from document). */
export function catalogSystemValueForField(
  key: keyof AiLeaseExtractionFields,
  slice: CatalogPrefillSlice,
  operationKind?: LeaseImportOperationKind,
): string | null {
  const { tenant, unit, property, lease } = slice;
  if (key === 'property_address' && property) {
    return [property.title, property.address, property.city].filter(Boolean).join(' · ') || null;
  }
  if (key === 'property_city' && property?.city) return property.city;
  if (key === 'unit_number' && unit?.unit_number) return unit.unit_number;
  if (key === 'floor' && unit?.floor != null) return String(unit.floor);
  if (key === 'net_area_sqm' && unit?.area_sqm != null) return String(unit.area_sqm);
  if (key === 'start_date' && lease?.start_date) {
    if (operationKind && preservesActiveLeasePeriod(operationKind)) return null;
    return formatIsoDateHe(lease.start_date.slice(0, 10));
  }
  if (key === 'end_date' && lease?.end_date) {
    if (operationKind && preservesActiveLeasePeriod(operationKind)) return null;
    return formatIsoDateHe(lease.end_date.slice(0, 10));
  }
  if (key === 'monthly_rent' && lease?.monthly_rent != null) return String(lease.monthly_rent);
  if (key === 'deposit' && lease?.deposit != null) return String(lease.deposit);
  if (key === 'include_vat' && lease?.include_vat != null) {
    return formatIncludeVatForUser(lease.include_vat);
  }
  if (key === 'vat_rate' && lease?.vat_rate != null) return formatVatRatePercentHe(lease.vat_rate);
  if (tenant) {
    if (key === 'landlord_name') return null;
  }
  void tenant;
  return null;
}

export function catalogTenantHintValues(slice: CatalogPrefillSlice): Record<string, string> {
  const t = slice.tenant;
  if (!t) return {};
  const out: Record<string, string> = {};
  if (t.company_name) out.company_name = t.company_name;
  else if (t.full_name) out.display_name = t.full_name;
  if (t.company_number) out.company_number = t.company_number;
  if (t.phone) out.phone = t.phone;
  if (t.email) out.email = t.email;
  if (t.full_name && t.company_name) out.contact_name = t.full_name;
  if (t.id_number) out.id_number = t.id_number;
  return out;
}