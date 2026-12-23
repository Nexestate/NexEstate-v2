import { businessTodayYmd, diffCalendarDays } from '../datetimeIl';
import type { AiLeaseCatalogLease, AiLeaseCatalogTenant, AiLeaseCatalogUnit } from './mockMatchCatalog';
import { describeUnitOccupancy } from './leaseUnitOccupancy';

export type PeriodConflictKind = 'overlap' | 'gap' | 'holdover' | 'future' | 'none';

export type LeaseReplacementPreview = {
  unit: AiLeaseCatalogUnit;
  occupancyKind: ReturnType<typeof describeUnitOccupancy>['kind'];
  currentTenantLabel: string | null;
  currentLease: AiLeaseCatalogLease | null;
  futureLeases: AiLeaseCatalogLease[];
  newTenantLabel: string | null;
  newStart: string | null;
  newEnd: string | null;
  proposedAgreedEnd: string | null;
  conflict: PeriodConflictKind;
  conflictHe: string | null;
  occupancyImpactHe: string;
  requiresAgreedEndApproval: boolean;
  activateImmediately: boolean;
};

function ymd(value?: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

export function dayBefore(ymdValue: string): string {
  const date = new Date(`${ymdValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function detectPeriodConflict(
  previousEnd: string | null,
  nextStart: string | null,
): { kind: PeriodConflictKind; messageHe: string | null } {
  if (!previousEnd || !nextStart) return { kind: 'none', messageHe: null };
  const gap = diffCalendarDays(previousEnd, nextStart);
  if (gap < 1) {
    return { kind: 'overlap', messageHe: `חפיפה: החוזה הקודם מסתיים ב-${previousEnd} והחדש מתחיל ב-${nextStart}.` };
  }
  if (gap > 1) {
    return { kind: 'gap', messageHe: `פער של ${gap - 1} ימים בין סיום ${previousEnd} לתחילת ${nextStart}.` };
  }
  return { kind: 'none', messageHe: null };
}

export function buildLeaseReplacementPreview(input: {
  unit: AiLeaseCatalogUnit;
  leases: AiLeaseCatalogLease[];
  tenants: AiLeaseCatalogTenant[];
  newTenantLabel?: string | null;
  newStart?: string | null;
  newEnd?: string | null;
  today?: string;
}): LeaseReplacementPreview {
  const today = input.today ?? businessTodayYmd();
  const occupancy = describeUnitOccupancy(input.unit, input.leases, input.tenants, today);
  const currentLease = occupancy.currentLeaseId
    ? input.leases.find((lease) => lease.id === occupancy.currentLeaseId) ?? null
    : null;
  const futureLeases = occupancy.futureLeaseIds
    .map((id) => input.leases.find((lease) => lease.id === id))
    .filter((lease): lease is AiLeaseCatalogLease => Boolean(lease));
  const newStart = ymd(input.newStart);
  const newEnd = ymd(input.newEnd);
  const proposedAgreedEnd = newStart ? dayBefore(newStart) : occupancy.currentLeaseEnd;
  const conflict = detectPeriodConflict(occupancy.currentLeaseEnd, newStart);
  const future = Boolean(newStart && newStart > today);
  const holdover = occupancy.kind === 'holdover';
  let conflictKind: PeriodConflictKind = conflict.kind;
  let conflictHe = conflict.messageHe;
  if (future) {
    conflictKind = conflict.kind === 'none' ? 'future' : conflict.kind;
    conflictHe = conflictHe ?? 'החוזה החדש מתחיל בעתיד — השוכר הנוכחי נשאר עד מועד ההפעלה.';
  } else if (holdover && conflict.kind === 'none') {
    conflictKind = 'holdover';
    conflictHe = 'החוזה הקודם הסתיים חוזית, אך היחידה עדיין מסומנת כתפוסה. נדרשת החלטה על סיום מוסכם או פינוי.';
  }
  const activateImmediately = Boolean(newStart && newStart <= today);
  return {
    unit: input.unit,
    occupancyKind: occupancy.kind,
    currentTenantLabel: occupancy.tenantLabel,
    currentLease,
    futureLeases,
    newTenantLabel: input.newTenantLabel ?? null,
    newStart,
    newEnd,
    proposedAgreedEnd,
    conflict: conflictKind,
    conflictHe,
    occupancyImpactHe: activateImmediately
      ? 'לאחר אישור, התפוסה תעבור לשוכר החדש במועד התחולה.'
      : 'התפוסה הנוכחית נשמרת עד מועד ההפעלה המאושר.',
    requiresAgreedEndApproval: Boolean(currentLease || occupancy.kind !== 'vacant'),
    activateImmediately,
  };
}
