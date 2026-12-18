/** Business clock for NexEstate. Default zone: Asia/Jerusalem. Timestamps stay UTC. */

export const BUSINESS_TIME_ZONE = 'Asia/Jerusalem';

function partsInZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const bag = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: bag.year ?? '1970',
    month: bag.month ?? '01',
    day: bag.day ?? '01',
    hour: bag.hour ?? '00',
    minute: bag.minute ?? '00',
    second: bag.second ?? '00',
  };
}

/** Calendar date in the business zone, without a clock time. */
export function businessTodayYmd(now = new Date(), timeZone = BUSINESS_TIME_ZONE): string {
  const p = partsInZone(now, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function addCalendarYearsYmd(ymd: string, years: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const year = (y ?? 1970) + years;
  const month = m ?? 1;
  let day = d ?? 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > lastDay) day = lastDay;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.POSITIVE_INFINITY;
  return Math.round((b - a) / 86_400_000);
}

export function nowUtcIso(now = new Date()): string {
  return now.toISOString();
}

export function formatBusinessDateTime(
  value: Date | string,
  options?: { timeZone?: string; withTime?: boolean },
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: options?.timeZone ?? BUSINESS_TIME_ZONE,
    dateStyle: 'short',
    timeStyle: options?.withTime === false ? undefined : 'short',
  }).format(date);
}

export function formatBusinessDate(ymdOrIso: string, timeZone = BUSINESS_TIME_ZONE): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymdOrIso)) {
    const [y, m, d] = ymdOrIso.split('-');
    return `${d}.${m}.${y}`;
  }
  return formatBusinessDateTime(ymdOrIso, { timeZone, withTime: false });
}

export function currentBusinessClockLabel(now = new Date()): string {
  return formatBusinessDateTime(now, { withTime: true });
}
