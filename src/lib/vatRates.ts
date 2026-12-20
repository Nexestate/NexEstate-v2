/**
 * Central Israeli VAT schedule.
 * Official source: Tax Authority interpretation 01/2025 and VAT order —
 * 18% applies when the tax-charge date is on or after 2025-01-01; 17% remains
 * for earlier charge dates. Do not rewrite stored historical lease rates.
 */

export type VatScheduleEntry = {
  fromInclusive: string;
  toExclusive: string | null;
  ratePercent: number;
  sourceHe: string;
};

export const IL_VAT_SCHEDULE: VatScheduleEntry[] = [
  {
    fromInclusive: '2015-10-01',
    toExclusive: '2025-01-01',
    ratePercent: 17,
    sourceHe: 'שיעור מע״מ כללי 17% עד 31.12.2024',
  },
  {
    fromInclusive: '2025-01-01',
    toExclusive: null,
    ratePercent: 18,
    sourceHe: 'הוראת פרשנות 01/2025 — 18% ממועד חיוב 01.01.2025',
  },
];

function ymd(value: Date | string): string {
  if (typeof value === 'string') return value.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

export function israelVatRatePercentOn(chargeDate: Date | string): number {
  const day = ymd(chargeDate);
  for (let i = IL_VAT_SCHEDULE.length - 1; i >= 0; i -= 1) {
    const row = IL_VAT_SCHEDULE[i]!;
    if (day >= row.fromInclusive && (row.toExclusive == null || day < row.toExclusive)) {
      return row.ratePercent;
    }
  }
  return IL_VAT_SCHEDULE[0]!.ratePercent;
}

export function israelStandardVatRatePercentNow(now = new Date()): number {
  return israelVatRatePercentOn(now);
}

/** New transactions: use an explicit stored rate, otherwise the rate valid on the charge date. */
export function resolveVatRateForCharge(input: {
  storedRatePercent?: number | null;
  chargeDate?: Date | string | null;
  now?: Date;
}): { ratePercent: number; source: 'stored' | 'schedule' } {
  if (typeof input.storedRatePercent === 'number' && input.storedRatePercent > 0) {
    return { ratePercent: input.storedRatePercent, source: 'stored' };
  }
  const date = input.chargeDate ?? input.now ?? new Date();
  return { ratePercent: israelVatRatePercentOn(date), source: 'schedule' };
}

export function vatRateAsFraction(ratePercent: number): number {
  return ratePercent > 1 ? ratePercent / 100 : ratePercent;
}

/** DB leases store percent (18); extraction may use fraction (0.18). */
export function normalizeVatRateToPercent(rate: number | null | undefined): number | null {
  if (rate == null || !Number.isFinite(rate)) return null;
  if (rate === 0) return 0;
  if (rate < 0) return null;
  if (rate > 1) return rate;
  return rate * 100;
}

export function normalizeVatRateToFraction(rate: number | null | undefined): number | null {
  const pct = normalizeVatRateToPercent(rate);
  if (pct == null) return null;
  return pct / 100;
}

export function formatVatRatePercentHe(rate: number | null | undefined): string {
  const pct = normalizeVatRateToPercent(rate);
  if (pct == null) return '—';
  const rounded = pct % 1 === 0 ? Math.round(pct) : Math.round(pct * 100) / 100;
  return `${rounded}%`;
}
