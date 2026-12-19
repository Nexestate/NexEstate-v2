import { businessTodayYmd, diffCalendarDays } from '../datetimeIl';

export type LeaseTermVersion = {
  id: string;
  effectiveFrom: string;
  monthlyRent?: number | null;
  endDate?: string | null;
  deposit?: number | null;
  source: 'original' | 'annex' | 'renewal';
  approved: boolean;
};

export type EffectiveDatingResult = {
  current: LeaseTermVersion | null;
  future: LeaseTermVersion[];
  historical: LeaseTermVersion[];
  conflicts: string[];
};

function isYmd(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Future approved terms stay inactive until their effective date. History is never deleted. */
export function resolveEffectiveLeaseTerms(
  versions: LeaseTermVersion[],
  today = businessTodayYmd(),
): EffectiveDatingResult {
  const conflicts: string[] = [];
  const approved = versions.filter((row) => row.approved && isYmd(row.effectiveFrom));
  const byDate = new Map<string, LeaseTermVersion[]>();
  for (const row of approved) {
    const list = byDate.get(row.effectiveFrom) ?? [];
    list.push(row);
    byDate.set(row.effectiveFrom, list);
  }
  for (const [date, rows] of byDate) {
    if (rows.length > 1) {
      conflicts.push(`קיימות ${rows.length} גרסאות מאושרות לאותו מועד תחולה (${date}). נדרשת החלטה אנושית.`);
    }
  }

  const ordered = [...approved].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1]!;
    const next = ordered[i]!;
    if (prev.endDate && prev.endDate >= next.effectiveFrom && prev.effectiveFrom !== next.effectiveFrom) {
      conflicts.push('יש חפיפה בין תקופת חוזה קיימת למועד תחולה של נספח.');
    }
    if (diffCalendarDays(prev.effectiveFrom, next.effectiveFrom) < 0) {
      conflicts.push('מועד תחולה אינו בסדר כרונולוגי.');
    }
  }

  const currentCandidates = ordered.filter((row) => row.effectiveFrom <= today);
  const current = currentCandidates[currentCandidates.length - 1] ?? null;
  const future = ordered.filter((row) => row.effectiveFrom > today);
  const historical = current
    ? ordered.filter((row) => row.effectiveFrom < current.effectiveFrom)
    : ordered.filter((row) => row.effectiveFrom < today);

  return { current, future, historical, conflicts };
}

export function isRetroactiveEffectiveDate(effectiveFrom: string, today = businessTodayYmd()): boolean {
  return isYmd(effectiveFrom) && effectiveFrom < today;
}

export function canActivateFutureTerms(input: {
  effectiveFrom: string;
  humanApproved: boolean;
  retroactiveAcknowledged?: boolean;
  today?: string;
}): { ok: boolean; reasonHe: string } {
  const today = input.today ?? businessTodayYmd();
  if (!input.humanApproved) {
    return { ok: false, reasonHe: 'שינוי תנאים מחייב אישור אנושי.' };
  }
  if (!isYmd(input.effectiveFrom)) {
    return { ok: false, reasonHe: 'יש להזין מועד תחולה תקין.' };
  }
  if (isRetroactiveEffectiveDate(input.effectiveFrom, today) && !input.retroactiveAcknowledged) {
    return { ok: false, reasonHe: 'מועד תחולה רטרואקטיבי מחייב אישור ובדיקת השפעה.' };
  }
  return { ok: true, reasonHe: 'התנאים העתידיים יישמרו בנפרד עד מועד התחולה.' };
}
