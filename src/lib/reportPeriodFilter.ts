import type { Payment } from '../types/domain';

export type ReportPeriodPreset =
  | 'snapshot'
  | 'current_month'
  | 'prev_month'
  | 'quarter'
  | 'ytd'
  | 'custom';

export type ReportPeriodRange = { start: Date; end: Date };

const PRESETS: ReportPeriodPreset[] = [
  'snapshot',
  'current_month',
  'prev_month',
  'quarter',
  'ytd',
  'custom',
];

export const REPORT_PERIOD_LABELS: Record<ReportPeriodPreset, string> = {
  snapshot: 'מצב נוכחי (ללא סינון תקופה)',
  current_month: 'החודש הנוכחי',
  prev_month: 'החודש הקודם',
  quarter: 'רבעון נוכחי',
  ytd: 'השנה הנוכחית',
  custom: 'טווח מותאם',
};

export function parseReportPeriod(searchParams: URLSearchParams): {
  preset: ReportPeriodPreset;
  from: string | null;
  to: string | null;
} {
  const raw = searchParams.get('period');
  const preset = PRESETS.includes(raw as ReportPeriodPreset) ? (raw as ReportPeriodPreset) : 'snapshot';
  return {
    preset,
    from: searchParams.get('from'),
    to: searchParams.get('to'),
  };
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function resolveReportPeriodRange(
  preset: ReportPeriodPreset,
  fromIso?: string | null,
  toIso?: string | null,
): ReportPeriodRange | null {
  if (preset === 'snapshot') return null;

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === 'current_month') {
    return {
      start: startOfDay(new Date(y, m, 1)),
      end: endOfDay(new Date(y, m + 1, 0)),
    };
  }
  if (preset === 'prev_month') {
    return {
      start: startOfDay(new Date(y, m - 1, 1)),
      end: endOfDay(new Date(y, m, 0)),
    };
  }
  if (preset === 'quarter') {
    const qStart = Math.floor(m / 3) * 3;
    return {
      start: startOfDay(new Date(y, qStart, 1)),
      end: endOfDay(new Date(y, qStart + 3, 0)),
    };
  }
  if (preset === 'ytd') {
    return { start: startOfDay(new Date(y, 0, 1)), end: endOfDay(now) };
  }
  if (preset === 'custom' && fromIso && toIso) {
    const start = startOfDay(new Date(fromIso));
    const end = endOfDay(new Date(toIso));
    if (Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && start <= end) {
      return { start, end };
    }
  }
  return null;
}

function paymentReferenceDate(payment: Payment): Date | null {
  const raw =
    payment.status === 'paid'
      ? payment.paid_at ?? payment.payment_date ?? payment.due_date
      : payment.due_date;
  const d = raw ? new Date(raw) : null;
  return d && Number.isFinite(d.getTime()) ? d : null;
}

/** Period filter applies to payment rows only (collected / due in range). */
export function paymentMatchesPeriod(payment: Payment, range: ReportPeriodRange | null): boolean {
  if (!range) return true;
  const d = paymentReferenceDate(payment);
  if (!d) return false;
  return d >= range.start && d <= range.end;
}

export function collectedPaymentsInPeriod(
  payments: Payment[],
  range: ReportPeriodRange | null,
): Payment[] {
  return payments.filter(
    (p) => p.status === 'paid' && paymentMatchesPeriod(p, range),
  );
}