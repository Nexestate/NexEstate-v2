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
  return String(value);
}

function statusFor(previous: unknown, next: unknown, mentioned: boolean): AnnexFieldStatus {
  if (!mentioned) return previous == null || previous === '' ? 'unknown' : 'unchanged';
  if ((previous == null || previous === '') && next != null && next !== '') return 'added';
  if (previous != null && previous !== '' && (next == null || next === '')) return 'unknown';
  if (String(previous) === String(next)) return 'unchanged';
  return 'changed';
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

  const rows: AnnexCompareRow[] = [
    {
      field: 'monthly_rent',
      labelHe: 'דמי שכירות',
      previous: show(existing?.monthly_rent),
      next: show(extraction.fields.monthly_rent?.value),
      deltaHe:
        rent?.monthlyDelta != null
          ? `${rent.monthlyDelta > 0 ? '+' : ''}${rent.monthlyDelta.toLocaleString('he-IL')} ₪ לחודש`
          : '—',
      status: statusFor(existing?.monthly_rent, extraction.fields.monthly_rent?.value, extraction.fields.monthly_rent?.value != null),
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
      deltaHe: '—',
      status: statusFor(existing?.deposit, extraction.fields.deposit?.value, extraction.fields.deposit?.value != null),
      sourcePage: extraction.fields.deposit?.source_page,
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
