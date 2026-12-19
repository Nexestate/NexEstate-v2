export type RentChangeBasis = 'net' | 'gross';

export type RentChangeSummary = {
  previousRent: number | null;
  newRent: number | null;
  percentChange: number | null;
  monthlyDelta: number | null;
  annualDelta: number | null;
  termDelta: number | null;
  previousPerSqm: number | null;
  newPerSqm: number | null;
  perSqmPercentChange: number | null;
  basisNoteHe: string;
};

export function rentPercentChange(previous: number | null | undefined, next: number | null | undefined): number | null {
  if (previous == null || next == null || !Number.isFinite(previous) || !Number.isFinite(next)) return null;
  if (previous === 0) return null;
  return ((next - previous) / previous) * 100;
}

export function summarizeRentChange(input: {
  previousRent?: number | null;
  newRent?: number | null;
  previousPerSqm?: number | null;
  newPerSqm?: number | null;
  monthsInTerm?: number;
  basis?: RentChangeBasis;
}): RentChangeSummary {
  const previousRent = input.previousRent ?? null;
  const newRent = input.newRent ?? null;
  const percentChange = rentPercentChange(previousRent, newRent);
  const monthlyDelta =
    previousRent != null && newRent != null && Number.isFinite(previousRent) && Number.isFinite(newRent)
      ? newRent - previousRent
      : null;
  const months = Math.max(1, input.monthsInTerm ?? 12);
  const annualDelta = monthlyDelta != null ? monthlyDelta * 12 : null;
  const termDelta = monthlyDelta != null ? monthlyDelta * months : null;
  const previousPerSqm = input.previousPerSqm ?? null;
  const newPerSqm = input.newPerSqm ?? null;
  const perSqmPercentChange = rentPercentChange(previousPerSqm, newPerSqm);
  const basisNoteHe =
    input.basis === 'gross' ? 'השוואה על בסיס ברוטו (כולל מע״מ לפי הנתון שחולץ)' : 'השוואה על בסיס נטו לפני מע״מ';

  return {
    previousRent,
    newRent,
    percentChange,
    monthlyDelta,
    annualDelta,
    termDelta,
    previousPerSqm,
    newPerSqm,
    perSqmPercentChange,
    basisNoteHe,
  };
}

export function rentFromPercent(previous: number, percent: number): number | null {
  if (!Number.isFinite(previous) || !Number.isFinite(percent) || previous === 0) return null;
  return previous * (1 + percent / 100);
}

export function rentFromPerSqm(perSqm: number, areaSqm: number): number | null {
  if (!Number.isFinite(perSqm) || !Number.isFinite(areaSqm) || areaSqm <= 0) return null;
  return perSqm * areaSqm;
}