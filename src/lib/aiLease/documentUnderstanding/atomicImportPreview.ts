import type { FieldReviewState } from '../leaseImportReviewGate';
import type { AiLeaseExistingLeaseSnapshot, AiLeaseExtraction } from '../types';
import { buildAtomicImportPlan, type ApprovedImportField, type LinkedRecordSnapshot } from './atomicImportPlan';

export type AtomicImportPreview = {
  writeKeys: string[];
  untouchedKeys: string[];
  inferredPayment: false;
  summaryHe: string;
};

function fieldValue(extraction: AiLeaseExtraction, key: string): unknown {
  if (key.startsWith('tenant.')) {
    const tenantKey = key.slice('tenant.'.length) as keyof AiLeaseExtraction['tenant_hint'];
    return extraction.tenant_hint[tenantKey] ?? null;
  }
  if (key.startsWith('lease.')) {
    const leaseKey = key.slice('lease.'.length) as keyof AiLeaseExtraction['fields'];
    const node = extraction.fields[leaseKey];
    if (node && typeof node === 'object' && 'value' in node) return node.value ?? null;
    return null;
  }
  if (key.startsWith('unit.')) {
    if (key === 'unit.unit_number') return extraction.fields.unit_number?.value ?? null;
    if (key === 'unit.area_sqm') return extraction.fields.net_area_sqm?.value ?? null;
  }
  return null;
}

function isApproved(review: FieldReviewState | undefined, key: string, acceptedKeys?: string[]): boolean {
  const shortKey = key.replace(/^(tenant|lease|unit)\./, '');
  const decision = review?.[key] ?? review?.[shortKey];
  if (decision?.status === 'not_in_contract' || decision?.status === 'not_relevant') return false;
  if (decision?.status === 'confirmed') return true;
  return Boolean(acceptedKeys?.includes(key) || acceptedKeys?.includes(shortKey));
}

function approvedField(
  extraction: AiLeaseExtraction,
  review: FieldReviewState | undefined,
  key: string,
  acceptedKeys?: string[],
): ApprovedImportField {
  const documentValue = fieldValue(extraction, key);
  const foundInDocument = documentValue != null && String(documentValue).trim() !== '';
  return {
    key,
    approved: isApproved(review, key, acceptedKeys),
    documentValue,
    foundInDocument,
  };
}

const PREVIEW_KEYS = [
  'tenant.display_name',
  'tenant.company_number',
  'tenant.id_number',
  'tenant.phone',
  'tenant.email',
  'unit.unit_number',
  'unit.area_sqm',
  'lease.start_date',
  'lease.end_date',
  'lease.monthly_rent',
  'lease.deposit',
  'lease.include_vat',
  'lease.payment_received',
] as const;

const PREVIEW_LABELS: Record<(typeof PREVIEW_KEYS)[number], string> = {
  'tenant.display_name': 'שם השוכר',
  'tenant.company_number': 'ח.פ. השוכר',
  'tenant.id_number': 'ת.ז. השוכר',
  'tenant.phone': 'טלפון',
  'tenant.email': 'דוא״ל',
  'unit.unit_number': 'יחידה',
  'unit.area_sqm': 'שטח',
  'lease.start_date': 'תחילת החוזה',
  'lease.end_date': 'סיום החוזה',
  'lease.monthly_rent': 'דמי שכירות',
  'lease.deposit': 'פיקדון',
  'lease.include_vat': 'מע״מ',
  'lease.payment_received': 'תשלום שהתקבל',
};

export function buildAtomicImportPreview(input: {
  extraction: AiLeaseExtraction;
  fieldReview?: FieldReviewState;
  acceptedKeys?: string[];
  existing: LinkedRecordSnapshot;
}): AtomicImportPreview {
  const fields = PREVIEW_KEYS.map((key) => approvedField(input.extraction, input.fieldReview, key, input.acceptedKeys));
  const plan = buildAtomicImportPlan(input.existing, fields);
  const writeKeys = fields
    .filter((field) => field.approved && field.foundInDocument && field.documentValue != null && field.documentValue !== '')
    .filter((field) => !plan.untouchedKeys.includes(field.key))
    .map((field) => field.key);

  const writeLabels = writeKeys.map((key) => PREVIEW_LABELS[key as (typeof PREVIEW_KEYS)[number]] ?? key);
  const untouchedLabels = plan.untouchedKeys.map(
    (key) => PREVIEW_LABELS[key as (typeof PREVIEW_KEYS)[number]] ?? key,
  );
  const summaryHe =
    writeKeys.length === 0
      ? `אין שדות מאושרים לכתיבה. רשומות קיימות, תשלומים והיסטוריה כספית נשארים ללא שינוי.${
          untouchedLabels.length ? ` ללא שינוי: ${untouchedLabels.join(', ')}.` : ''
        }`
      : `שדות מאושרים לכתיבה בתוכנית המבודדת: ${writeLabels.join(', ')}. ללא שינוי: ${
          untouchedLabels.join(', ') || 'אין'
        }. תשלומים לא יוסקו מהחוזה. השמירה העסקית מתבצעת בסביבה המבודדת, וכתיבת פרודקשן נשארת חסומה.`;

  return {
    writeKeys,
    untouchedKeys: plan.untouchedKeys,
    inferredPayment: false,
    summaryHe,
  };
}

export function snapshotFromExistingLease(lease: AiLeaseExistingLeaseSnapshot | null | undefined): LinkedRecordSnapshot {
  return {
    tenant: null,
    unit: null,
    lease: lease
      ? {
          start_date: lease.start_date ?? null,
          end_date: lease.end_date ?? null,
          monthly_rent: lease.monthly_rent ?? null,
          deposit: lease.deposit ?? null,
          include_vat: lease.include_vat ?? null,
        }
      : null,
  };
}
