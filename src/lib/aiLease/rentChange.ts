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

export type RentChangeKind =
  | 'rent'
  | 'vat_only'
  | 'area'
  | 'indexation'
  | 'management'
  | 'ancillary'
  | 'unknown';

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

export function classifyRentChangeKind(input: {
  previousRent?: number | null;
  newRent?: number | null;
  previousVatRate?: number | null;
  newVatRate?: number | null;
  previousAreaSqm?: number | null;
  newAreaSqm?: number | null;
  indexationOnly?: boolean;
  managementChanged?: boolean;
  ancillaryChanged?: boolean;
}): { kind: RentChangeKind; labelHe: string } {
  if (input.indexationOnly) return { kind: 'indexation', labelHe: 'השינוי נובע מהצמדה למדד, לא מעלייה חוזית חדשה.' };
  if (
    input.previousAreaSqm != null &&
    input.newAreaSqm != null &&
    input.previousAreaSqm !== input.newAreaSqm
  ) {
    return { kind: 'area', labelHe: 'השוואת מחיר למ״ר מחייבת בסיס שטח אחיד.' };
  }
  if (
    input.previousRent != null &&
    input.newRent != null &&
    input.previousRent === input.newRent &&
    input.previousVatRate != null &&
    input.newVatRate != null &&
    input.previousVatRate !== input.newVatRate
  ) {
    return { kind: 'vat_only', labelHe: 'השתנה שיעור המע״מ בלבד. אין להציג זאת כעליית שכירות.' };
  }
  if (input.managementChanged) return { kind: 'management', labelHe: 'השינוי הוא בדמי ניהול, לא בדמי השכירות.' };
  if (input.ancillaryChanged) return { kind: 'ancillary', labelHe: 'השינוי הוא בהוצאות נלוות.' };
  if (input.previousRent != null && input.newRent != null && input.previousRent !== input.newRent) {
    return { kind: 'rent', labelHe: input.newRent > input.previousRent ? 'עלייה בדמי השכירות.' : 'ירידה בדמי השכירות.' };
  }
  return { kind: 'unknown', labelHe: 'אין מספיק נתונים לסיווג השינוי.' };
}

export function resolveRentCalculator(input: {
  previousRent?: number | null;
  previousAreaSqm?: number | null;
  newRent?: number | null;
  percent?: number | null;
  newPerSqm?: number | null;
  newAreaSqm?: number | null;
  monthsInTerm?: number;
  previousBasis?: RentChangeBasis;
  newBasis?: RentChangeBasis;
  previousVatRate?: number | null;
  newVatRate?: number | null;
}): { summary: RentChangeSummary; conflictHe: string | null; kindHe: string } {
  const previousRent = input.previousRent ?? null;
  let newRent = input.newRent ?? null;
  if (newRent == null && previousRent != null && input.percent != null) {
    newRent = rentFromPercent(previousRent, input.percent);
  }
  const area = input.newAreaSqm ?? input.previousAreaSqm ?? null;
  if (newRent == null && input.newPerSqm != null && area != null) {
    newRent = rentFromPerSqm(input.newPerSqm, area);
  }

  let conflictHe: string | null = null;
  if (previousRent === 0) conflictHe = 'לא ניתן לחשב אחוז שינוי כאשר סכום הבסיס הוא אפס.';
  if (input.previousBasis && input.newBasis && input.previousBasis !== input.newBasis) {
    conflictHe = 'אין להשוות סכום נטו לסכום ברוטו. יש ליישר את בסיס ההשוואה.';
  }

  const previousPerSqm =
    previousRent != null && input.previousAreaSqm && input.previousAreaSqm > 0
      ? previousRent / input.previousAreaSqm
      : null;
  const newPerSqm =
    newRent != null && area && area > 0 ? newRent / area : input.newPerSqm ?? null;

  const summary = summarizeRentChange({
    previousRent,
    newRent,
    previousPerSqm,
    newPerSqm,
    monthsInTerm: input.monthsInTerm,
    basis: input.newBasis ?? input.previousBasis ?? 'net',
  });
  const kind = classifyRentChangeKind({
    previousRent,
    newRent,
    previousVatRate: input.previousVatRate,
    newVatRate: input.newVatRate,
    previousAreaSqm: input.previousAreaSqm,
    newAreaSqm: input.newAreaSqm,
  });
  return { summary, conflictHe, kindHe: kind.labelHe };
}
