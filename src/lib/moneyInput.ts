/** Parse user typing (with commas) into a canonical numeric string for forms. Empty → ''. */
export function sanitizeMoneyRaw(input: string, decimals: 0 | 2 = 0): string {
  const normalized = input.replace(/,/g, '').replace(/\s/g, '').trim();
  if (!normalized) return '';
  if (decimals === 0) {
    const digits = normalized.replace(/\D/g, '');
    return digits;
  }
  const m = normalized.match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!m) {
    const cleaned = normalized.replace(/[^\d.]/g, '');
    const parts = cleaned.split('.');
    const whole = parts[0] ?? '';
    const frac = (parts[1] ?? '').slice(0, 2);
    return frac.length ? `${whole}.${frac}` : whole;
  }
  const sign = m[1] ?? '';
  const whole = (m[2] ?? '').replace(/\D/g, '');
  const frac = (m[3] ?? '').slice(0, 2);
  if (!whole && !frac) return sign ? '-' : '';
  return frac.length ? `${sign}${whole || '0'}.${frac}` : `${sign}${whole}`;
}

export function formatMoneyDisplay(raw: string, decimals: 0 | 2 = 0): string {
  if (!raw || raw === '-') return raw === '-' ? '-' : '';
  const negative = raw.startsWith('-');
  const body = negative ? raw.slice(1) : raw;
  if (!body) return negative ? '-' : '';
  const [whole, frac] = body.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (decimals === 2 && frac !== undefined) {
    const f = (frac + '00').slice(0, 2);
    return `${negative ? '-' : ''}${grouped}.${f}`;
  }
  if (decimals === 2 && body.includes('.')) {
    return `${negative ? '-' : ''}${grouped}.`;
  }
  return `${negative ? '-' : ''}${grouped}`;
}

export function moneyRawToNumber(raw: string): number | null {
  const s = sanitizeMoneyRaw(raw, 2);
  if (!s || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Count digit characters strictly before index (for caret mapping). */
export function countDigitsBefore(str: string, index: number): number {
  let count = 0;
  const end = Math.max(0, Math.min(index, str.length));
  for (let i = 0; i < end; i++) {
    if (/\d/.test(str[i]!)) count++;
  }
  return count;
}

/** Map a digit index in the raw value to a display caret position (after that many digits). */
export function caretIndexForDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]!)) {
      seen++;
      if (seen >= digitCount) return i + 1;
    }
  }
  return formatted.length;
}

export type MoneyInputChangeResult = {
  raw: string;
  display: string;
  caret: number;
};

export function applyMoneyFieldChange(
  inputValue: string,
  selectionStart: number,
  decimals: 0 | 2,
): MoneyInputChangeResult {
  const digitBefore = countDigitsBefore(inputValue, selectionStart);
  const raw = sanitizeMoneyRaw(inputValue, decimals);
  const display = formatMoneyDisplay(raw, decimals);
  const caret = caretIndexForDigitCount(display, digitBefore);
  return { raw, display, caret };
}