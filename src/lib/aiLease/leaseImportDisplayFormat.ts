const DATE_KEYS = new Set<string>([
  'start_date',
  'end_date',
  'signature_date',
  'handover_date',
  'option_notice_deadline',
  'guarantee_expiry',
  'insurance_expiry',
]);

export function isLeaseDateKey(key: string): boolean {
  return DATE_KEYS.has(key);
}

/** `2021-07-01` → `01.07.2021`; anything else is returned unchanged. */
export function formatIsoDateHe(value: string): string {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : value;
}

/** Accepts DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY or ISO; returns ISO only for a real calendar date. */
export function parseDisplayDateToIso(raw: string): string | null {
  const t = raw.trim();
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const [y, mo, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : dmy
      ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
      : [NaN, NaN, NaN];
  if (!Number.isFinite(y)) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
