import { businessTodayYmd, diffCalendarDays } from './datetimeIl';
import { rentPercentChange } from './aiLease/rentChange';
import { projectLeaseIncomeForecast } from './reports/leaseIncomeForecast';
import type { Lease } from '../types/domain';

export type LeaseHistoryPoint = {
  leaseId: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  changeVsPreviousPercent: number | null;
  changeVsOriginalPercent: number | null;
  active: boolean;
};

export type LeaseContractSnapshot = {
  currentRent: number | null;
  originalRent: number | null;
  perSqm: number | null;
  remainingMonths: number;
  remainingContractIncome: number | null;
  nextSixMonthsContractIncome: number;
  history: LeaseHistoryPoint[];
  honestyHe: string;
};

function remainingMonths(endDate: string, today: string): number {
  if (!endDate || endDate < today) return 0;
  const days = diffCalendarDays(today, endDate);
  if (!Number.isFinite(days) || days < 0) return 0;
  return Math.max(1, Math.ceil(days / 30));
}

/** Read-only snapshot from stored leases. Does not invent annex versions or received income. */
export function buildLeaseContractSnapshot(
  leases: Lease[],
  options?: { areaSqm?: number | null; today?: string },
): LeaseContractSnapshot {
  const today = options?.today ?? businessTodayYmd();
  const ordered = [...leases].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const originalRent = ordered[0]?.monthly_rent ?? null;
  const history: LeaseHistoryPoint[] = ordered.map((lease, index) => {
    const previous = index > 0 ? ordered[index - 1]?.monthly_rent ?? null : null;
    return {
      leaseId: lease.id,
      startDate: lease.start_date,
      endDate: lease.end_date,
      monthlyRent: lease.monthly_rent,
      changeVsPreviousPercent: rentPercentChange(previous, lease.monthly_rent),
      changeVsOriginalPercent: rentPercentChange(originalRent, lease.monthly_rent),
      active: lease.is_active,
    };
  });
  const active = ordered.filter((lease) => lease.is_active && lease.end_date >= today);
  const activeFallback = ordered.filter((lease) => lease.is_active);
  const current = active[active.length - 1] ?? activeFallback[activeFallback.length - 1] ?? null;
  const currentRent = current?.monthly_rent ?? null;
  const area = options?.areaSqm ?? null;
  const perSqm =
    currentRent != null && area != null && Number.isFinite(area) && area > 0 ? currentRent / area : null;
  const months = current ? remainingMonths(current.end_date, today) : 0;
  const remainingContractIncome = currentRent != null && months > 0 ? currentRent * months : null;
  const nextSixMonthsContractIncome = projectLeaseIncomeForecast(leases, {
    monthsAhead: 6,
    from: new Date(`${today}T00:00:00Z`),
  }).reduce((sum, point) => sum + point.projectedIncome, 0);

  return {
    currentRent,
    originalRent,
    perSqm,
    remainingMonths: months,
    remainingContractIncome,
    nextSixMonthsContractIncome,
    history,
    honestyHe:
      'הסכומים מבוססים על חוזים שמורים בלבד. זו הכנסה חוזית, לא תקבול בפועל, ולא תחזית מחידוש שלא אושר.',
  };
}
