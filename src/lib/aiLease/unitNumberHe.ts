/** Reject common OCR false positives (e.g. standalone "AS") as unit numbers. */
export function isPlausibleUnitNumber(value: string | null | undefined): boolean {
  const t = (value ?? '').trim();
  if (!t || t.length > 12) return false;
  if (/^(as|bs|os|no|id|hp|vat)$/i.test(t)) return false;
  if (/^[a-z]{1,2}$/i.test(t) && !/\d/.test(t)) return false;
  return /^[A-Za-z0-9\-\/\u05D0-\u05EA+.]+$/u.test(t);
}

/** Two-digit value that is only the suffix of a tenant phone — not a unit label. */
export function unitNumberLooksLikePhoneSuffix(unit: string, phone?: string | null): boolean {
  const unitDigits = unit.replace(/\D/g, '');
  if (unitDigits.length !== 2) return false;
  const phoneDigits = (phone ?? '').replace(/\D/g, '');
  const local = phoneDigits.startsWith('972') ? `0${phoneDigits.slice(3)}` : phoneDigits;
  return /^0\d{8,9}$/.test(local) && local.endsWith(unitDigits);
}

export function sanitizeExtractedUnitNumber(
  value: string | null | undefined,
  context?: { tenantPhone?: string | null; hadUnitLabel?: boolean },
): string | null {
  const t = (value ?? '').trim();
  if (!isPlausibleUnitNumber(t)) return null;
  if (unitNumberLooksLikePhoneSuffix(t, context?.tenantPhone)) return null;
  if (/^\d{2}$/.test(t) && !context?.hadUnitLabel) return null;
  return t;
}