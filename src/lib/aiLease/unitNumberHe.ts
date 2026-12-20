/** Reject common OCR false positives (e.g. standalone "AS") as unit numbers. */
export function isPlausibleUnitNumber(value: string | null | undefined): boolean {
  const t = (value ?? '').trim();
  if (!t || t.length > 12) return false;
  if (/^(as|bs|os|no|id|hp|vat)$/i.test(t)) return false;
  if (/^[a-z]{1,2}$/i.test(t) && !/\d/.test(t)) return false;
  if (/^\d{2}$/.test(t)) return false;
  return /^[A-Za-z0-9\-\/\u05D0-\u05EA+.]+$/u.test(t);
}

export function sanitizeExtractedUnitNumber(value: string | null | undefined): string | null {
  const t = (value ?? '').trim();
  return isPlausibleUnitNumber(t) ? t : null;
}