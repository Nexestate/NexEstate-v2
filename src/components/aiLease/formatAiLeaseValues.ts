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
    return JSON.stringify(value, null, 0);
  }
  return String(value);
}