/** Money helpers for lease extraction. Clause numbers are never treated as currency. */

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function parseMoneyAmount(raw: string): number | null {
  const normalized = raw.replace(/[,\s]/g, '').replace(/[^\d.]/g, '');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? roundMoney(n) : null;
}

const CURRENCY_RE = /(?:₪|ש["״']ח|שח|ils|nis)/i;

/** `7.1` / `8.3` next to a clause marker is a section id, not rent. */
export function looksLikeClauseAmount(raw: string, nearby: string): boolean {
  const token = raw.replace(/[,\s]/g, '').trim();
  if (!/^\d{1,2}\.\d{1,2}$/.test(token)) return false;
  if (CURRENCY_RE.test(nearby) && /לחודש|לשנה|לחודשיים/.test(nearby)) return false;
  if (new RegExp(String.raw`${token.replace('.', '\\.')}\s*[\(\)]`).test(nearby)) return true;
  if (/(?:סעיף|ס'\s*)\s*\d/.test(nearby)) return true;
  return !CURRENCY_RE.test(nearby);
}

export function formatMoneyHe(value: number): string {
  const rounded = roundMoney(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}
