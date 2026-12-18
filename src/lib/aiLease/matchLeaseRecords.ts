import type {
  AiLeaseCatalogLease,
  AiLeaseCatalogProperty,
  AiLeaseCatalogTenant,
  AiLeaseCatalogUnit,
} from './mockMatchCatalog';
import type { AiLeaseMatchCatalog } from './liveMatchCatalog';
import type { AiLeaseExtraction } from './types';

export type MatchReason = {
  entity: 'tenant' | 'property' | 'unit' | 'lease';
  score: number;
  reasonHe: string;
};

export type RankedMatch<T> = { row: T; score: number; reasons: MatchReason[] };

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function digits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

export function rankTenantMatches(
  extraction: AiLeaseExtraction,
  tenants: AiLeaseCatalogTenant[],
): RankedMatch<AiLeaseCatalogTenant>[] {
  const name = norm(extraction.tenant_hint.display_name);
  const company = norm(extraction.tenant_hint.company_name);
  const idNumber = digits(extraction.tenant_hint.id_number || extraction.tenant_hint.fake_id_number);
  const phone = digits(extraction.tenant_hint.phone || extraction.tenant_hint.fake_phone);
  const email = norm(extraction.tenant_hint.email);
  const companyNumber = digits(extraction.tenant_hint.company_number);

  return tenants
    .map((tenant) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      if (idNumber && digits(tenant.id_number) === idNumber) {
        score += 50;
        reasons.push({ entity: 'tenant', score: 50, reasonHe: 'תעודת זהות תואמת' });
      }
      if (companyNumber && digits(tenant.company_number) === companyNumber) {
        score += 50;
        reasons.push({ entity: 'tenant', score: 50, reasonHe: 'ח.פ. תואם' });
      }
      if (phone && (digits(tenant.phone) === phone || digits(tenant.mobile) === phone)) {
        score += 30;
        reasons.push({ entity: 'tenant', score: 30, reasonHe: 'טלפון תואם' });
      }
      if (email && norm(tenant.email) === email) {
        score += 30;
        reasons.push({ entity: 'tenant', score: 30, reasonHe: 'דוא״ל תואם' });
      }
      if (name && name !== 'לא זוהה שם שוכר' && norm(tenant.full_name) === name) {
        score += 20;
        reasons.push({ entity: 'tenant', score: 20, reasonHe: 'שם שוכר תואם' });
      }
      if (company && norm(tenant.company_name) === company) {
        score += 20;
        reasons.push({ entity: 'tenant', score: 20, reasonHe: 'שם חברה תואם' });
      }
      return { row: tenant, score, reasons };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function rankPropertyMatches(
  extraction: AiLeaseExtraction,
  properties: AiLeaseCatalogProperty[],
): RankedMatch<AiLeaseCatalogProperty>[] {
  const address = norm(extraction.fields.property_address?.value);
  return properties
    .map((property) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      const hay = `${norm(property.title)} ${norm(property.address)} ${norm(property.city)}`;
      if (address && hay.includes(address)) {
        score += 35;
        reasons.push({ entity: 'property', score: 35, reasonHe: 'כתובת או שם נכס מופיעים במסמך' });
      } else if (address) {
        const tokens = address.split(' ').filter((t) => t.length > 2);
        const hits = tokens.filter((token) => hay.includes(token)).length;
        if (hits >= 2) {
          score += 20;
          reasons.push({ entity: 'property', score: 20, reasonHe: 'חלק מכתובת הנכס תואם' });
        }
      }
      return { row: property, score, reasons };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function rankUnitMatches(
  extraction: AiLeaseExtraction,
  units: AiLeaseCatalogUnit[],
  propertyId?: string | null,
): RankedMatch<AiLeaseCatalogUnit>[] {
  const unitNumber = norm(extraction.fields.unit_number?.value);
  const floor = extraction.fields.floor?.value;
  const area = extraction.fields.net_area_sqm?.value;
  return units
    .filter((unit) => !propertyId || unit.property_id === propertyId)
    .map((unit) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      if (unitNumber && (norm(unit.unit_number) === unitNumber || norm(unit.label).includes(unitNumber))) {
        score += 30;
        reasons.push({ entity: 'unit', score: 30, reasonHe: 'מספר יחידה תואם' });
      }
      if (floor != null && unit.floor != null && Number(unit.floor) === Number(floor)) {
        score += 15;
        reasons.push({ entity: 'unit', score: 15, reasonHe: 'קומה תואמת' });
      }
      if (area != null && unit.area_sqm != null && Math.abs(Number(unit.area_sqm) - Number(area)) < 0.6) {
        score += 15;
        reasons.push({ entity: 'unit', score: 15, reasonHe: 'שטח תואם' });
      }
      return { row: unit, score, reasons };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function rankLeaseMatches(
  extraction: AiLeaseExtraction,
  leases: AiLeaseCatalogLease[],
  tenantId?: string | null,
  unitId?: string | null,
): RankedMatch<AiLeaseCatalogLease>[] {
  const start = extraction.fields.start_date?.value;
  const end = extraction.fields.end_date?.value;
  return leases
    .map((lease) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      if (tenantId && lease.tenant_id === tenantId) {
        score += 25;
        reasons.push({ entity: 'lease', score: 25, reasonHe: 'אותו שוכר' });
      }
      if (unitId && lease.unit_id === unitId) {
        score += 25;
        reasons.push({ entity: 'lease', score: 25, reasonHe: 'אותה יחידה' });
      }
      if (start && lease.start_date === start) {
        score += 15;
        reasons.push({ entity: 'lease', score: 15, reasonHe: 'תאריך התחלה תואם' });
      }
      if (end && lease.end_date === end) {
        score += 10;
        reasons.push({ entity: 'lease', score: 10, reasonHe: 'תאריך סיום תואם' });
      }
      return { row: lease, score, reasons };
    })
    .filter((row) => row.score >= 25)
    .sort((a, b) => b.score - a.score);
}

export function uniqueTop<T>(ranked: RankedMatch<T>[]): RankedMatch<T> | null {
  if (ranked.length === 0) return null;
  if (ranked.length > 1 && ranked[0]!.score === ranked[1]!.score) return null;
  return ranked[0]!;
}

export function explainMatch(catalog: AiLeaseMatchCatalog, extraction: AiLeaseExtraction): string {
  const tenantRanked = rankTenantMatches(extraction, catalog.tenants);
  const tenant = uniqueTop(tenantRanked);
  const property = uniqueTop(rankPropertyMatches(extraction, catalog.properties));
  const unit = uniqueTop(
    rankUnitMatches(extraction, catalog.units, property?.row.id ?? tenant?.row.property_id),
  );
  const lease = uniqueTop(rankLeaseMatches(extraction, catalog.leases, tenant?.row.id, unit?.row.id));
  const parts: string[] = [];
  if (tenant) {
    parts.push(`שוכר: ${tenant.reasons.map((r) => r.reasonHe).join(', ')}`);
  } else if (tenantRanked.length > 1) {
    parts.push('נמצאו כמה שוכרים דומים. יש לבחור ידנית כדי למנוע שיוך שגוי.');
  } else {
    parts.push('לא נמצא שוכר תואם. אפשר להכין יצירת שוכר חדש מהפרטים שחולצו, לאחר אישור.');
  }
  if (property) parts.push(`נכס: ${property.reasons.map((r) => r.reasonHe).join(', ')}`);
  if (unit) parts.push(`יחידה: ${unit.reasons.map((r) => r.reasonHe).join(', ')}`);
  else parts.push('לא נמצאה יחידה תואמת. אפשר לבחור יחידה קיימת או להכין יצירה חדשה.');
  if (lease) parts.push(`חוזה: ${lease.reasons.map((r) => r.reasonHe).join(', ')}`);
  return parts.join(' · ');
}
