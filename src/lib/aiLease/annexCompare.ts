import { summarizeRentChange, type RentChangeSummary } from './rentChange';
import type { AiLeaseExistingLeaseSnapshot, AiLeaseExtraction } from './types';

export type AnnexFieldStatus = 'changed' | 'added' | 'removed' | 'unchanged' | 'unknown' | 'conflict';

export type AnnexCompareRow = {
  field: string;
  labelHe: string;
  previous: string;
  next: string;
  deltaHe: string;
  status: AnnexFieldStatus;
  sourcePage?: number;
};

function show(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'כן' : 'לא';
  return String(value);
}

function statusFor(previous: unknown, next: unknown, mentioned: boolean): AnnexFieldStatus {
  if (!mentioned) return previous == null || previous === '' ? 'unknown' : 'unchanged';
  if ((previous == null || previous === '') && next != null && next !== '') return 'added';
  if (previous != null && previous !== '' && (next == null || next === '')) return 'unknown';
  if (String(previous) === String(next)) return 'unchanged';
  return 'changed';
}

function moneyDelta(previous: unknown, next: unknown): string {
  if (typeof previous !== 'number' || typeof next !== 'number') return '—';
  const delta = next - previous;
  return `${delta > 0 ? '+' : ''}${delta.toLocaleString('he-IL')} ₪`;
}

export function compareAnnexToLease(
  extraction: AiLeaseExtraction,
  existing: AiLeaseExistingLeaseSnapshot | null | undefined,
): { rows: AnnexCompareRow[]; rent: RentChangeSummary | null } {
  const rent = existing
    ? summarizeRentChange({
        previousRent: existing.monthly_rent ?? null,
        newRent: extraction.fields.monthly_rent?.value ?? null,
        basis: existing.monthly_rent_includes_vat ? 'gross' : 'net',
      })
    : null;

  const extractedVatBasis = extraction.fields.monthly_rent_includes_vat?.value;
  const vatConflict =
    existing?.monthly_rent_includes_vat != null &&
    extractedVatBasis != null &&
    existing.monthly_rent_includes_vat !== extractedVatBasis;

  const rows: AnnexCompareRow[] = [
    {
      field: 'monthly_rent',
      labelHe: 'דמי שכירות',
      previous: show(existing?.monthly_rent),
      next: show(extraction.fields.monthly_rent?.value),
      deltaHe:
        rent?.monthlyDelta != null
          ? `${rent.monthlyDelta > 0 ? '+' : ''}${rent.monthlyDelta.toLocaleString('he-IL')} ₪ לחודש${
              rent.percentChange != null ? ` · ${rent.percentChange.toFixed(1)}%` : ''
            }`
          : '—',
      status: vatConflict
        ? 'conflict'
        : statusFor(existing?.monthly_rent, extraction.fields.monthly_rent?.value, extraction.fields.monthly_rent?.value != null),
      sourcePage: extraction.fields.monthly_rent?.source_page,
    },
    {
      field: 'start_date',
      labelHe: 'תחילת שכירות',
      previous: show(existing?.start_date),
      next: show(extraction.fields.start_date?.value),
      deltaHe: '—',
      status: statusFor(existing?.start_date, extraction.fields.start_date?.value, Boolean(extraction.fields.start_date?.value)),
      sourcePage: extraction.fields.start_date?.source_page,
    },
    {
      field: 'end_date',
      labelHe: 'סיום שכירות',
      previous: show(existing?.end_date),
      next: show(extraction.fields.end_date?.value),
      deltaHe: '—',
      status: statusFor(existing?.end_date, extraction.fields.end_date?.value, Boolean(extraction.fields.end_date?.value)),
      sourcePage: extraction.fields.end_date?.source_page,
    },
    {
      field: 'deposit',
      labelHe: 'פיקדון',
      previous: show(existing?.deposit),
      next: show(extraction.fields.deposit?.value),
      deltaHe: moneyDelta(existing?.deposit, extraction.fields.deposit?.value),
      status: statusFor(existing?.deposit, extraction.fields.deposit?.value, extraction.fields.deposit?.value != null),
      sourcePage: extraction.fields.deposit?.source_page,
    },
    {
      field: 'vat_rate',
      labelHe: 'שיעור מע״מ',
      previous: show(existing?.vat_rate),
      next: show(extraction.fields.vat_rate?.value),
      deltaHe: '—',
      status: statusFor(existing?.vat_rate, extraction.fields.vat_rate?.value, extraction.fields.vat_rate?.value != null),
      sourcePage: extraction.fields.vat_rate?.source_page,
    },
    {
      field: 'guarantee_amount',
      labelHe: 'ערבות',
      previous: '—',
      next: show(extraction.fields.guarantee_amount?.value),
      deltaHe: '—',
      status: extraction.fields.guarantee_amount?.value != null ? 'added' : 'unknown',
      sourcePage: extraction.fields.guarantee_amount?.source_page,
    },
    {
      field: 'unit_number',
      labelHe: 'יחידה',
      previous: '—',
      next: show(extraction.fields.unit_number?.value),
      deltaHe: '—',
      status: extraction.fields.unit_number?.value ? 'added' : 'unknown',
      sourcePage: extraction.fields.unit_number?.source_page,
    },
    {
      field: 'net_area_sqm',
      labelHe: 'שטח',
      previous: '—',
      next: show(extraction.fields.net_area_sqm?.value ?? extraction.fields.gross_area_sqm?.value),
      deltaHe: '—',
      status:
        extraction.fields.net_area_sqm?.value != null || extraction.fields.gross_area_sqm?.value != null
          ? 'added'
          : 'unknown',
      sourcePage: extraction.fields.net_area_sqm?.source_page ?? extraction.fields.gross_area_sqm?.source_page,
    },
    {
      field: 'payment_terms',
      labelHe: 'תנאי תשלום',
      previous: '—',
      next: show(extraction.fields.payment_terms?.value),
      deltaHe: '—',
      status: extraction.fields.payment_terms?.value ? 'added' : 'unknown',
      sourcePage: extraction.fields.payment_terms?.source_page,
    },
  ];

  return { rows, rent };
}

export function annexStatusLabelHe(status: AnnexFieldStatus): string {
  switch (status) {
    case 'changed':
      return 'השתנה';
    case 'added':
      return 'נוסף';
    case 'removed':
      return 'בוטל במפורש';
    case 'unchanged':
      return 'ללא שינוי';
    case 'conflict':
      return 'סתירה לבדיקה';
    default:
      return 'לא זוהה';
  }
}
