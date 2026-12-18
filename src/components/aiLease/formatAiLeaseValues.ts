export function formatAiLeaseDisplayValue(value: unknown): string {
  if (value === undefined) return '—';
  if (value === null) return 'ריק';
  if (typeof value === 'boolean') return value ? 'כן' : 'לא';
  if (typeof value === 'number') {
    if (value > 0 && value <= 1 && !Number.isInteger(value)) {
      return `${Math.round(value * 100)}%`;
    }
    return value.toLocaleString('he-IL');
  }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (typeof rec.type === 'string' && ('frequency_months' in rec || 'notes' in rec || rec.type.length > 0)) {
      const typeHe: Record<string, string> = {
        cpi: 'הצמדה למדד',
        fixed: 'סכום קבוע',
        none: 'ללא הצמדה',
        other: 'הצמדה אחרת',
        unknown: 'סוג הצמדה לא ברור',
      };
      const parts = [
        typeHe[rec.type] ?? rec.type,
        typeof rec.frequency_months === 'number' ? `כל ${rec.frequency_months} חודשים` : null,
        typeof rec.notes === 'string' && rec.notes.trim() ? rec.notes.trim() : null,
      ].filter(Boolean);
      return parts.join(' · ');
    }
    return JSON.stringify(value, null, 0);
  }
  return String(value);
}