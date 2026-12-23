import type { AiLeaseExtraction, AiLeaseExistingLeaseSnapshot, AiLeaseMatchRefs } from './types';
import type { TenantIdentityStub } from './duplicateTenantDetection';
import { detectPossibleDuplicateTenants } from './duplicateTenantDetection';

export type AiLeaseCatalogProperty = {
  id: string;
  title: string;
  address?: string | null;
  city?: string | null;
};
export type AiLeaseCatalogUnit = {
  id: string;
  property_id: string;
  label: string;
  unit_number?: string | null;
  floor?: number | null;
  area_sqm?: number | null;
};
export type AiLeaseCatalogTenant = TenantIdentityStub & {
  property_id: string;
  email?: string | null;
  mobile?: string | null;
  company_name?: string | null;
  company_number?: string | null;
};
export type AiLeaseCatalogLease = AiLeaseExistingLeaseSnapshot & {
  property_id: string;
  unit_id?: string;
  tenant_id?: string;
  label: string;
};

/** קטלוג מקומי לפיילוט — מוחלף בנתוני Supabase בשלב עתידי. */
export const AI_LEASE_DEMO_CATALOG = {
  properties: [
    { id: 'prop-demo-tlv', title: 'מגדל לדוגמה — תל אביב', address: 'הרצל 1', city: 'תל אביב' },
    { id: 'prop-demo-haifa', title: 'מרכז מסחרי לדוגמה — חיפה', address: 'הנמל 8', city: 'חיפה' },
    { id: 'prop-demo-logistics', title: 'מתחם לוגיסטיקה לדוגמה — דרום', address: 'התעשייה 3', city: 'באר שבע' },
  ] satisfies AiLeaseCatalogProperty[],
  units: [
    { id: 'unit-demo-12', property_id: 'prop-demo-tlv', label: 'קומה 12 — משרד A', unit_number: '12A', floor: 12, area_sqm: 86 },
    { id: 'unit-demo-12b', property_id: 'prop-demo-tlv', label: 'קומה 12 — משרד B', unit_number: '12B', floor: 12, area_sqm: 64 },
    { id: 'unit-demo-11a', property_id: 'prop-demo-tlv', label: 'קומה 11 — משרד A', unit_number: '11A', floor: 11, area_sqm: 90 },
    { id: 'unit-demo-11b', property_id: 'prop-demo-tlv', label: 'קומה 11 — משרד B', unit_number: '11B', floor: 11, area_sqm: 72 },
    { id: 'unit-demo-10a', property_id: 'prop-demo-tlv', label: 'קומה 10 — משרד A', unit_number: '10A', floor: 10, area_sqm: 110 },
    { id: 'unit-demo-09a', property_id: 'prop-demo-tlv', label: 'קומה 9 — משרד A', unit_number: '9A', floor: 9, area_sqm: 80 },
    { id: 'unit-demo-g1', property_id: 'prop-demo-haifa', label: 'חנות כניסה G1', unit_number: 'G1', floor: 0, area_sqm: 48 },
    { id: 'unit-demo-wh7', property_id: 'prop-demo-logistics', label: 'מחסן 7', unit_number: '7', floor: 0, area_sqm: 220 },
  ] satisfies AiLeaseCatalogUnit[],
  tenants: [
    {
      id: 'tenant-demo-1',
      property_id: 'prop-demo-tlv',
      full_name: 'חברת דוגמה בע"מ',
      id_number: '999000111',
      phone: '050-000-0000',
    },
    {
      id: 'tenant-demo-2',
      property_id: 'prop-demo-haifa',
      full_name: 'רשת קמעונאות לדוגמה בע"מ',
      id_number: '888111222',
      phone: '052-111-2222',
    },
    {
      id: 'tenant-demo-3',
      property_id: 'prop-demo-logistics',
      full_name: 'לוגיסטיקה לדוגמה בע"מ',
      phone: '03-000-0000',
    },
    {
      id: 'tenant-demo-4',
      property_id: 'prop-demo-tlv',
      full_name: 'משרד עתידי לדוגמה בע"מ',
      phone: '050-111-2222',
    },
    {
      id: 'tenant-demo-5',
      property_id: 'prop-demo-tlv',
      full_name: 'שוכר מסתיים לדוגמה בע"מ',
      phone: '050-333-4444',
    },
  ] satisfies AiLeaseCatalogTenant[],
  leases: [
    {
      id: 'lease-demo-1',
      property_id: 'prop-demo-tlv',
      unit_id: 'unit-demo-12',
      tenant_id: 'tenant-demo-1',
      label: 'חוזה משרדים פעיל לדוגמה',
      start_date: '2025-01-01',
      end_date: '2028-02-29',
      monthly_rent: 17000,
      deposit: 51000,
      include_vat: true,
      vat_rate: 0.18,
      monthly_rent_includes_vat: false,
    },
    {
      id: 'lease-demo-2',
      property_id: 'prop-demo-haifa',
      unit_id: 'unit-demo-g1',
      tenant_id: 'tenant-demo-2',
      label: 'חוזה מסחרי לדוגמה',
      start_date: '2024-01-01',
      end_date: '2027-06-14',
      monthly_rent: 12000,
    },
    {
      id: 'lease-demo-3',
      property_id: 'prop-demo-logistics',
      unit_id: 'unit-demo-wh7',
      tenant_id: 'tenant-demo-3',
      label: 'חוזה מחסן לדוגמה',
      start_date: '2023-01-01',
      end_date: '2025-12-31',
      monthly_rent: 9800,
      deposit: 20000,
    },
    {
      id: 'lease-demo-ending',
      property_id: 'prop-demo-tlv',
      unit_id: 'unit-demo-11a',
      tenant_id: 'tenant-demo-5',
      label: 'חוזה לקראת סיום לדוגמה',
      start_date: '2025-01-01',
      end_date: '2027-02-28',
      monthly_rent: 14000,
    },
    {
      id: 'lease-demo-holdover',
      property_id: 'prop-demo-tlv',
      unit_id: 'unit-demo-10a',
      tenant_id: 'tenant-demo-4',
      label: 'חוזה שפג לדוגמה',
      start_date: '2023-01-01',
      end_date: '2025-12-31',
      monthly_rent: 16000,
    },
    {
      id: 'lease-demo-future',
      property_id: 'prop-demo-tlv',
      unit_id: 'unit-demo-09a',
      tenant_id: 'tenant-demo-4',
      label: 'חוזה עתידי לדוגמה',
      start_date: '2027-04-01',
      end_date: '2029-03-31',
      monthly_rent: 15000,
    },
  ] satisfies AiLeaseCatalogLease[],
};

const FIXTURE_LEASE_MAP: Record<string, string> = {
  'synthetic-lease-office-tlv-001': 'lease-demo-1',
  'synthetic-lease-retail-002': 'lease-demo-2',
  'synthetic-lease-warehouse-003': 'lease-demo-3',
};

export type AiLeaseMatchSuggestion = {
  refs: AiLeaseMatchRefs;
  existingLease: AiLeaseExistingLeaseSnapshot | null;
  duplicateDetection: ReturnType<typeof detectPossibleDuplicateTenants>;
  reasonHe?: string;
  createTenantProposed?: boolean;
  createUnitProposed?: boolean;
  ambiguous?: boolean;
  tenantCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  propertyCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  unitCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
};

export function suggestMatchForExtraction(extraction: AiLeaseExtraction): AiLeaseMatchSuggestion {
  const leaseId = FIXTURE_LEASE_MAP[extraction.fixture_id];
  const lease = AI_LEASE_DEMO_CATALOG.leases.find((l) => l.id === leaseId) ?? null;
  const tenant =
    lease?.tenant_id != null
      ? AI_LEASE_DEMO_CATALOG.tenants.find((t) => t.id === lease.tenant_id)
      : undefined;
  const unit =
    lease?.unit_id != null ? AI_LEASE_DEMO_CATALOG.units.find((u) => u.id === lease.unit_id) : undefined;
  const property =
    lease?.property_id != null
      ? AI_LEASE_DEMO_CATALOG.properties.find((p) => p.id === lease.property_id)
      : undefined;

  const duplicateDetection = detectPossibleDuplicateTenants(
    AI_LEASE_DEMO_CATALOG.tenants,
    extraction.tenant_hint,
  );

  const refs: AiLeaseMatchRefs = {
    property_id: property?.id ?? null,
    property_label: property?.title ?? null,
    unit_id: unit?.id ?? null,
    unit_label: unit?.label ?? null,
    tenant_id: tenant?.id ?? null,
    tenant_label: tenant?.full_name ?? null,
    lease_id: lease?.id ?? null,
    lease_label: lease?.label ?? null,
  };

  const existingLease: AiLeaseExistingLeaseSnapshot | null = lease
    ? {
        id: lease.id,
        start_date: lease.start_date,
        end_date: lease.end_date,
        monthly_rent: lease.monthly_rent,
        deposit: lease.deposit,
        include_vat: lease.include_vat,
        vat_rate: lease.vat_rate,
        monthly_rent_includes_vat: lease.monthly_rent_includes_vat,
      }
    : null;

  return {
    refs,
    existingLease,
    duplicateDetection,
    reasonHe: [
      tenant ? `שוכר: שם השוכר במסמך תואם לרשומה הקיימת` : 'לא נמצא שוכר תואם',
      property ? 'נכס: הנכס המשויך לחוזה הדוגמה' : null,
      unit ? 'יחידה: היחידה המשויכת לחוזה הדוגמה' : 'לא נמצאה יחידה תואמת',
      lease ? 'חוזה: נמצא חוזה קיים לאותו שוכר ויחידה' : null,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}