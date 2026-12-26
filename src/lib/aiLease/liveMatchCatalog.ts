import { isDemoMode, requireSupabase } from '../services/serviceHelpers';
import { resolveTenantDisplayName } from './entityNormalize';
import { detectPossibleDuplicateTenants } from './duplicateTenantDetection';
import {
  explainMatch,
  identifierTenantHit,
  rankLeaseMatches,
  rankPropertyMatches,
  rankTenantMatches,
  rankUnitMatches,
  uniqueTop,
} from './matchLeaseRecords';
import {
  AI_LEASE_DEMO_CATALOG,
  type AiLeaseCatalogLease,
  type AiLeaseCatalogProperty,
  type AiLeaseCatalogTenant,
  type AiLeaseCatalogUnit,
  type AiLeaseMatchSuggestion,
} from './mockMatchCatalog';
import type { AiLeaseExtraction, AiLeaseExistingLeaseSnapshot, AiLeaseMatchRefs } from './types';
import { DEMO_LEASES, DEMO_PROPERTIES, DEMO_TENANTS } from '../../data/demoData.extended';

export type AiLeaseMatchCatalog = {
  properties: AiLeaseCatalogProperty[];
  units: AiLeaseCatalogUnit[];
  tenants: AiLeaseCatalogTenant[];
  leases: AiLeaseCatalogLease[];
};

function mergeById<T extends { id: string }>(primary: T[], extra: T[]): T[] {
  const seen = new Set(primary.map((row) => row.id));
  return [...primary, ...extra.filter((row) => !seen.has(row.id))];
}

function demoPortfolioCatalog(): AiLeaseMatchCatalog {
  const leaseByTenant = new Map(DEMO_LEASES.map((lease) => [lease.tenant_id, lease]));
  return {
    properties: DEMO_PROPERTIES.filter((property) => property.units.length > 0).map((property) => ({
      id: property.id,
      title: property.title,
      address: property.address ?? null,
      city: property.city ?? null,
    })),
    units: DEMO_PROPERTIES.flatMap((property) =>
      property.units.map((unit) => ({
        id: unit.id,
        property_id: unit.property_id,
        label: unit.unit_name || unit.unit_number || 'יחידה',
        unit_number: unit.unit_number ?? null,
        floor: null,
        area_sqm: unit.area_sqm ?? null,
      })),
    ),
    tenants: DEMO_TENANTS.map((tenant) => ({
      id: tenant.id,
      property_id: leaseByTenant.get(tenant.id)?.property_id ?? '',
      full_name: tenant.full_name,
      phone: tenant.phone ?? null,
      email: tenant.email ?? null,
      company_name: tenant.company_name ?? null,
    })),
    leases: DEMO_LEASES.map((lease) => ({
      id: lease.id,
      property_id: lease.property_id,
      unit_id: lease.unit_id,
      tenant_id: lease.tenant_id,
      label: `${lease.tenant_name ?? 'חוזה'} · יח׳ ${lease.unit_number ?? ''}`.trim(),
      start_date: lease.start_date,
      end_date: lease.end_date,
      monthly_rent: lease.monthly_rent,
      deposit: lease.deposit,
    })),
  };
}

export async function loadAiLeaseMatchCatalog(): Promise<AiLeaseMatchCatalog> {
  if (isDemoMode()) {
    const portfolio = demoPortfolioCatalog();
    return {
      properties: mergeById<AiLeaseCatalogProperty>(AI_LEASE_DEMO_CATALOG.properties, portfolio.properties),
      units: mergeById<AiLeaseCatalogUnit>(AI_LEASE_DEMO_CATALOG.units, portfolio.units),
      tenants: mergeById<AiLeaseCatalogTenant>(AI_LEASE_DEMO_CATALOG.tenants, portfolio.tenants),
      leases: mergeById<AiLeaseCatalogLease>(AI_LEASE_DEMO_CATALOG.leases, portfolio.leases),
    };
  }

  const client = requireSupabase();
  const [propertiesRes, unitsRes, tenantsRes, leasesRes] = await Promise.all([
    client.from('properties').select('id, title, address, city'),
    client.from('property_units').select('id, property_id, unit_number, unit_name, floor, area_sqm'),
    client
      .from('tenants')
      .select('id, full_name, phone, email, id_number, company_name, company_number, property_id, unit_id'),
    client
      .from('leases')
      .select(
        'id, property_id, unit_id, tenant_id, start_date, end_date, monthly_rent, deposit, include_vat, vat_rate',
      ),
  ]);

  if (propertiesRes.error) throw propertiesRes.error;
  if (unitsRes.error) throw unitsRes.error;
  if (tenantsRes.error) throw tenantsRes.error;
  if (leasesRes.error) throw leasesRes.error;

  const properties = (propertiesRes.data ?? []).map((row) => ({
    id: row.id as string,
    title: (row.title as string) || 'נכס',
    address: (row.address as string | null) ?? null,
    city: (row.city as string | null) ?? null,
  }));
  const units = (unitsRes.data ?? []).map((row) => ({
    id: row.id as string,
    property_id: row.property_id as string,
    label: ((row.unit_name as string | null) || (row.unit_number as string | null) || 'יחידה').toString(),
    unit_number: (row.unit_number as string | null) ?? null,
    floor: (row.floor as number | null) ?? null,
    area_sqm: (row.area_sqm as number | null) ?? null,
  }));
  const tenants = (tenantsRes.data ?? []).map((row) => ({
    id: row.id as string,
    property_id:
      (row.property_id as string | null) ||
      units.find((u) => u.id === (row.unit_id as string | null))?.property_id ||
      '',
    full_name: (row.full_name as string) || 'שוכר',
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    id_number: (row.id_number as string | null) ?? null,
    company_name: (row.company_name as string | null) ?? null,
    company_number: (row.company_number as string | null) ?? null,
  }));
  const leases = (leasesRes.data ?? []).map((row) => {
    const tenant = tenants.find((t) => t.id === row.tenant_id);
    const unit = units.find((u) => u.id === row.unit_id);
    return {
      id: row.id as string,
      property_id: row.property_id as string,
      unit_id: (row.unit_id as string | null) ?? undefined,
      tenant_id: (row.tenant_id as string | null) ?? undefined,
      label: [tenant?.full_name, unit?.label].filter(Boolean).join(' · ') || 'חוזה',
      start_date: row.start_date as string | undefined,
      end_date: row.end_date as string | undefined,
      monthly_rent: row.monthly_rent as number | undefined,
      deposit: (row.deposit as number | null) ?? undefined,
      include_vat: (row.include_vat as boolean | null) ?? undefined,
      vat_rate: (row.vat_rate as number | null) ?? undefined,
    } satisfies AiLeaseCatalogLease;
  });

  return { properties, units, tenants, leases };
}

export function suggestMatchFromCatalog(
  extraction: AiLeaseExtraction,
  catalog: AiLeaseMatchCatalog,
  options?: { preferLeaseId?: string | null },
): AiLeaseMatchSuggestion {
  const tenantRanked = rankTenantMatches(extraction, catalog.tenants);
  const tenantHit = uniqueTop(tenantRanked);
  const tenantAuto = identifierTenantHit(tenantRanked);
  const propertyHit = uniqueTop(rankPropertyMatches(extraction, catalog.properties));
  const unitHit = uniqueTop(
    rankUnitMatches(extraction, catalog.units, propertyHit?.row.id ?? tenantAuto?.row.property_id ?? tenantHit?.row.property_id, {
      leases: catalog.leases,
      tenants: catalog.tenants,
      tenantId: tenantAuto?.row.id ?? tenantHit?.row.id,
    }),
  );
  const preferredLease = options?.preferLeaseId
    ? catalog.leases.find((row) => row.id === options.preferLeaseId)
    : undefined;
  const leaseHit = preferredLease
    ? { row: preferredLease, score: 100, reasons: [{ entity: 'lease' as const, score: 100, reasonHe: 'נבחר מכרטיס החוזה' }] }
    : uniqueTop(rankLeaseMatches(extraction, catalog.leases, tenantAuto?.row.id, unitHit?.row.id));

  const preferredTenant = preferredLease?.tenant_id
    ? catalog.tenants.find((row) => row.id === preferredLease.tenant_id)
    : undefined;
  const matchedTenant = tenantAuto?.row ?? (options?.preferLeaseId ? preferredTenant ?? null : null);
  const leaseStrong = leaseHit && leaseHit.score >= 40;
  const propertyFromLease =
    leaseStrong && leaseHit?.row.property_id
      ? catalog.properties.find((p) => p.id === leaseHit.row.property_id)
      : undefined;
  const propertyFromDoc =
    propertyHit && propertyHit.score >= 28 ? propertyHit.row : undefined;
  const property = propertyFromLease ?? propertyFromDoc;

  const unitFromLease =
    leaseStrong && leaseHit?.row.unit_id ? catalog.units.find((u) => u.id === leaseHit.row.unit_id) : undefined;
  const unitFromDoc =
    unitHit &&
    unitHit.score >= 30 &&
    !unitHit.reasons.some((r) => r.reasonHe.includes('נדרש אימות') || r.reasonHe.includes('התאמה חלקית'))
      ? unitHit.row
      : undefined;
  const unit = unitFromLease ?? unitFromDoc ?? undefined;

  const ambiguous = !preferredLease && tenantRanked.length > 1 && !tenantAuto;
  const refs: AiLeaseMatchRefs = {
    property_id: property?.id ?? null,
    property_label: property?.title ?? null,
    unit_id: unit?.id ?? null,
    unit_label: unit?.label ?? null,
    tenant_id: matchedTenant?.id ?? null,
    tenant_label: matchedTenant?.full_name ?? null,
    lease_id: leaseStrong || preferredLease ? (leaseHit?.row.id ?? null) : null,
    lease_label: leaseStrong || preferredLease ? (leaseHit?.row.label ?? null) : null,
  };

  const existingLease: AiLeaseExistingLeaseSnapshot | null =
    (leaseStrong || preferredLease) && leaseHit
      ? {
          id: leaseHit.row.id,
          start_date: leaseHit.row.start_date,
          end_date: leaseHit.row.end_date,
          monthly_rent: leaseHit.row.monthly_rent,
          deposit: leaseHit.row.deposit,
          include_vat: leaseHit.row.include_vat,
          vat_rate: leaseHit.row.vat_rate,
          monthly_rent_includes_vat: leaseHit.row.monthly_rent_includes_vat,
        }
      : null;

  return {
    refs,
    existingLease,
    duplicateDetection: detectPossibleDuplicateTenants(catalog.tenants, extraction.tenant_hint),
    reasonHe: explainMatch(catalog, extraction),
    createTenantProposed: (() => {
      if (matchedTenant || tenantAuto || ambiguous || tenantRanked.length > 0) return false;
      const h = extraction.tenant_hint;
      const resolved = resolveTenantDisplayName({
        blockName: h.display_name,
        companyName: h.company_name,
        regexName: h.display_name,
        signatoryName: h.signatory_name ?? h.contact_name,
      });
      return resolved.display_name !== 'לא זוהה שם שוכר';
    })(),
    tenantCandidates: tenantRanked.slice(0, 5).map((row) => ({
      id: row.row.id,
      label: row.row.full_name,
      reasonHe: row.reasons.map((r) => r.reasonHe).join(', '),
      score: row.score,
    })),
    propertyCandidates: rankPropertyMatches(extraction, catalog.properties)
      .slice(0, 5)
      .map((row) => ({
        id: row.row.id,
        label: row.row.title,
        reasonHe: row.reasons.map((r) => r.reasonHe).join(', ') || 'התאמה חלשה — יש לאמת',
        score: row.score,
      })),
    unitCandidates: rankUnitMatches(
      extraction,
      catalog.units,
      property?.id ?? tenantAuto?.row.property_id,
      { leases: catalog.leases, tenants: catalog.tenants, tenantId: tenantAuto?.row.id },
    )
      .slice(0, 5)
      .map((row) => ({
        id: row.row.id,
        label: row.row.label,
        reasonHe: row.reasons.map((r) => r.reasonHe).join(', '),
        score: row.score,
      })),
    createUnitProposed: !unit,
    ambiguous,
  };
}
