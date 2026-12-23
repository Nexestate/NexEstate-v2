import type {
  AiLeaseCatalogLease,
  AiLeaseCatalogProperty,
  AiLeaseCatalogTenant,
  AiLeaseCatalogUnit,
} from './mockMatchCatalog';
import type { AiLeaseMatchCatalog } from './liveMatchCatalog';
import type { AiLeaseExtraction } from './types';
import { normalizePartyName, significantNameTokens } from './leaseTextNormalize';
import { inferTenantEntityKind } from './tenantHintPresentation';

export type MatchReason = {
  entity: 'tenant' | 'property' | 'unit' | 'lease';
  score: number;
  reasonHe: string;
};

export type RankedMatch<T> = { row: T; score: number; reasons: MatchReason[] };

function digits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

function tokenOverlap(a: string, b: string): string[] {
  const left = new Set(significantNameTokens(a));
  return significantNameTokens(b).filter((token) => left.has(token) || normalizePartyName(a).includes(token));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = row[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min((row[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, prev + cost);
      prev = temp;
    }
  }
  return row[b.length] ?? 0;
}

function nearName(a: string, b: string): boolean {
  const left = normalizePartyName(a);
  const right = normalizePartyName(b);
  if (!left || !right) return false;
  if (left.includes(right) || right.includes(left)) return true;
  const dist = levenshtein(left, right);
  return dist <= Math.max(1, Math.floor(Math.min(left.length, right.length) * 0.2));
}

function companyNumberNear(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length !== b.length) return false;
  let mismatches = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) mismatches += 1;
    if (mismatches > 1) return false;
  }
  return mismatches === 1;
}

export function rankTenantMatches(
  extraction: AiLeaseExtraction,
  tenants: AiLeaseCatalogTenant[],
): RankedMatch<AiLeaseCatalogTenant>[] {
  const name = extraction.tenant_hint.display_name;
  const company = extraction.tenant_hint.company_name;
  const idNumber = digits(extraction.tenant_hint.id_number || extraction.tenant_hint.fake_id_number);
  const phone = digits(extraction.tenant_hint.phone || extraction.tenant_hint.fake_phone);
  const email = (extraction.tenant_hint.email ?? '').trim().toLowerCase();
  const companyNumber = digits(extraction.tenant_hint.company_number);
  const signatoryName = extraction.tenant_hint.signatory_name;
  const signatoryNorm = signatoryName ? normalizePartyName(signatoryName) : '';
  const nameUnknown = !name || name === 'לא זוהה שם שוכר';
  const extractedKind = inferTenantEntityKind(extraction.tenant_hint);
  const companyNorm = company ? normalizePartyName(company) : '';

  return tenants
    .map((tenant) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      const tenantNameNorm = normalizePartyName(tenant.full_name);
      if (
        signatoryNorm &&
        tenantNameNorm === signatoryNorm &&
        !(companyNumber && digits(tenant.company_number) === companyNumber)
      ) {
        return { row: tenant, score: 0, reasons: [] };
      }
      if (idNumber && digits(tenant.id_number) === idNumber) {
        score += 50;
        reasons.push({ entity: 'tenant', score: 50, reasonHe: 'תעודת זהות תואמת' });
      }
      const tenantHp = digits(tenant.company_number);
      if (companyNumber && tenantHp === companyNumber) {
        score += 50;
        reasons.push({ entity: 'tenant', score: 50, reasonHe: 'ח.פ. תואם' });
      } else if (companyNumber && tenantHp && companyNumberNear(companyNumber, tenantHp)) {
        score += 38;
        reasons.push({
          entity: 'tenant',
          score: 38,
          reasonHe: 'ח.פ. קרוב (שגיאת ספרה אפשרית בקריאה)',
        });
      }
      if (phone && (digits(tenant.phone) === phone || digits(tenant.mobile) === phone)) {
        score += 30;
        reasons.push({ entity: 'tenant', score: 30, reasonHe: 'טלפון תואם' });
      }
      if (email && (tenant.email ?? '').trim().toLowerCase() === email) {
        score += 30;
        reasons.push({ entity: 'tenant', score: 30, reasonHe: 'דוא״ל תואם' });
      }
      if (!nameUnknown && normalizePartyName(tenant.full_name) === normalizePartyName(name)) {
        score += 20;
        reasons.push({ entity: 'tenant', score: 20, reasonHe: 'שם שוכר תואם' });
      } else if (!nameUnknown) {
        const overlap = tokenOverlap(name, tenant.full_name);
        if (overlap.length > 0) {
          const add = Math.min(18, overlap.length * 12);
          score += add;
          reasons.push({
            entity: 'tenant',
            score: add,
            reasonHe: `שם חלקי: ${overlap.join(', ')}`,
          });
        } else if (nearName(name, tenant.full_name)) {
          score += 10;
          reasons.push({ entity: 'tenant', score: 10, reasonHe: 'שם דומה או עם שגיאת כתיב' });
        }
      }
      if (extractedKind === 'company' && companyNorm) {
        const recordCompanyNorm = normalizePartyName(tenant.company_name ?? '');
        const companyAligned =
          (recordCompanyNorm && (recordCompanyNorm === companyNorm || tokenOverlap(company!, tenant.company_name ?? '').length > 0)) ||
          (companyNumber && tenantHp === companyNumber);
        if (!companyAligned && signatoryNorm && tenantNameNorm === signatoryNorm) {
          return { row: tenant, score: 0, reasons: [] };
        }
        if (!tenant.company_name && !companyAligned && signatoryNorm && tenantNameNorm === signatoryNorm) {
          return { row: tenant, score: 0, reasons: [] };
        }
        if (companyAligned && tenant.company_name && tenant.full_name && tenantNameNorm !== companyNorm) {
          reasons.push({
            entity: 'tenant',
            score: 0,
            reasonHe: `חברה במערכת: ${tenant.company_name} · איש קשר: ${tenant.full_name}`,
          });
        }
        if (companyAligned && tenant.company_name) {
          score += 8;
          reasons.push({ entity: 'tenant', score: 8, reasonHe: 'התאמה לרשומת חברה במערכת' });
        }
        if (!companyAligned && !tenant.company_name && score > 0 && score < 40) {
          score = Math.min(score, 12);
          reasons.push({ entity: 'tenant', score: 0, reasonHe: 'ייתכן איש קשר בלבד — לא שם החברה מהמסמך' });
        }
      }
      if (company && tenant.company_name && normalizePartyName(tenant.company_name) === normalizePartyName(company)) {
        score += 20;
        reasons.push({ entity: 'tenant', score: 20, reasonHe: 'שם חברה תואם' });
      } else if (
        company &&
        tenant.company_name &&
        normalizePartyName(company).replace(/\s/g, '') === normalizePartyName(tenant.company_name).replace(/\s/g, '')
      ) {
        score += 18;
        reasons.push({ entity: 'tenant', score: 18, reasonHe: 'שם חברה תואם אחרי נירמול רווחים וקיצורים' });
      } else if (company && tenant.company_name && tokenOverlap(company, tenant.company_name).length > 0) {
        score += 14;
        reasons.push({ entity: 'tenant', score: 14, reasonHe: 'שם חברה חלקי' });
      } else if (company && tenant.company_name && nearName(company, tenant.company_name)) {
        score += 12;
        reasons.push({ entity: 'tenant', score: 12, reasonHe: 'שם חברה דומה או עם שגיאת OCR' });
      } else if (!nameUnknown && tokenOverlap(name, tenant.company_name ?? '').length > 0) {
        score += 12;
        reasons.push({ entity: 'tenant', score: 12, reasonHe: 'שם החברה במערכת מופיע בחוזה' });
      }
      const distinctive = significantNameTokens(company || name).filter((token) => token.length >= 4);
      for (const token of distinctive) {
        const inCompany = normalizePartyName(tenant.company_name ?? '').includes(token);
        const inName = normalizePartyName(tenant.full_name).includes(token);
        if (inCompany || inName) {
          const add = inCompany ? 16 : 12;
          score += add;
          reasons.push({
            entity: 'tenant',
            score: add,
            reasonHe: `מילת מפתח בשם: ${token}`,
          });
          break;
        }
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
  const address = extraction.fields.property_address?.value ?? '';
  return properties
    .map((property) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      const hay = normalizePartyName(`${property.title} ${property.address ?? ''} ${property.city ?? ''}`);
      const needle = normalizePartyName(address);
      if (needle && hay.includes(needle)) {
        score += 35;
        reasons.push({ entity: 'property', score: 35, reasonHe: 'כתובת או שם נכס מופיעים במסמך' });
      } else if (needle) {
        const hits = significantNameTokens(address).filter((token) => hay.includes(token)).length;
        if (hits >= 1) {
          score += hits >= 2 ? 20 : 12;
          reasons.push({ entity: 'property', score: hits >= 2 ? 20 : 12, reasonHe: 'חלק מכתובת הנכס תואם' });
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
  context?: {
    leases?: Array<{ unit_id?: string; tenant_id?: string; start_date?: string; end_date?: string }>;
    tenants?: Array<{ id: string; full_name: string; company_name?: string | null }>;
    tenantId?: string | null;
  },
): RankedMatch<AiLeaseCatalogUnit>[] {
  const unitNumber = normalizePartyName(extraction.fields.unit_number?.value);
  const floor = extraction.fields.floor?.value;
  const netArea = extraction.fields.net_area_sqm?.value;
  const grossArea = extraction.fields.gross_area_sqm?.value;
  const tenantName = extraction.tenant_hint.company_name || extraction.tenant_hint.display_name;
  return units
    .filter((unit) => !propertyId || unit.property_id === propertyId)
    .map((unit) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      if (unitNumber && (normalizePartyName(unit.unit_number) === unitNumber || normalizePartyName(unit.label).includes(unitNumber))) {
        score += 30;
        reasons.push({ entity: 'unit', score: 30, reasonHe: 'מספר יחידה תואם' });
      }
      if (floor != null && unit.floor != null && Number(unit.floor) === Number(floor)) {
        score += 15;
        reasons.push({ entity: 'unit', score: 15, reasonHe: 'קומה תואמת' });
      }
      if (unit.area_sqm != null && (netArea != null || grossArea != null)) {
        const netDiff = netArea != null ? Math.abs(Number(unit.area_sqm) - Number(netArea)) : Number.POSITIVE_INFINITY;
        const grossDiff = grossArea != null ? Math.abs(Number(unit.area_sqm) - Number(grossArea)) : Number.POSITIVE_INFINITY;
        if (netDiff < 0.6) {
          score += 18;
          reasons.push({ entity: 'unit', score: 18, reasonHe: 'שטח נטו תואם' });
        } else if (grossDiff < 0.6) {
          score += 12;
          reasons.push({ entity: 'unit', score: 12, reasonHe: 'שטח ברוטו תואם' });
        } else if (Math.min(netDiff, grossDiff) >= 3) {
          score = Math.min(score, 8);
          const docArea = netArea ?? grossArea;
          reasons.push({
            entity: 'unit',
            score: 0,
            reasonHe: `שטח במערכת: ${unit.area_sqm} מ״ר · במסמך: ${docArea} — נדרש אימות`,
          });
        }
      }
      const unitLeases = (context?.leases ?? []).filter((lease) => lease.unit_id === unit.id);
      const relatedTenant = unitLeases
        .map((lease) => context?.tenants?.find((tenant) => tenant.id === lease.tenant_id))
        .find(Boolean);
      if (context?.tenantId && unitLeases.some((lease) => lease.tenant_id === context.tenantId)) {
        score += 16;
        reasons.push({ entity: 'unit', score: 16, reasonHe: 'השוכר המזוהה כבר משויך ליחידה' });
      } else if (relatedTenant && tenantName && nearName(tenantName, relatedTenant.company_name || relatedTenant.full_name)) {
        score += 10;
        reasons.push({ entity: 'unit', score: 10, reasonHe: 'שוכר נוכחי או קודם דומה לשם בחוזה' });
      }
      if (score > 0 && score < 25) {
        reasons.push({ entity: 'unit', score: 0, reasonHe: 'התאמה חלקית — יש לבחור ידנית' });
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

export function identifierTenantHit<T>(ranked: RankedMatch<T>[]): RankedMatch<T> | null {
  const top = uniqueTop(ranked);
  if (!top || top.score < 30) return null;
  return top;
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
  if (tenant && tenant.score >= 30) {
    parts.push(`שוכר: ${tenant.reasons.map((r) => r.reasonHe).join(', ')}`);
  } else if (tenant) {
    parts.push(
      `הצעה לבדיקה: ${tenant.row.full_name} (${tenant.reasons.map((r) => r.reasonHe).join(', ')}). אין שיוך אוטומטי עד אישור.`,
    );
  } else if (tenantRanked.length > 1) {
    parts.push(
      `נמצאו כמה שוכרים דומים: ${tenantRanked
        .slice(0, 3)
        .map((row) => row.row.full_name)
        .join(', ')}. יש לבחור ידנית.`,
    );
  } else {
    parts.push('לא נמצא שוכר תואם. אפשר להכין יצירת שוכר חדש מהפרטים שחולצו, לאחר אישור.');
  }
  if (property) parts.push(`נכס: ${property.reasons.map((r) => r.reasonHe).join(', ')}`);
  if (unit) parts.push(`יחידה: ${unit.reasons.map((r) => r.reasonHe).join(', ')}`);
  else parts.push('לא נמצאה יחידה תואמת. אפשר לבחור יחידה קיימת או להכין יצירה חדשה.');
  if (lease) parts.push(`חוזה: ${lease.reasons.map((r) => r.reasonHe).join(', ')}`);
  return parts.join(' · ');
}
