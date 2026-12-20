import { businessTodayYmd } from '../datetimeIl';

export type BusinessAlertKind =
  | 'lease_end'
  | 'annex_renewal_prep'
  | 'option_deadline'
  | 'rent_change_future'
  | 'guarantee_expiry'
  | 'insurance_expiry'
  | 'payment_overdue'
  | 'maintenance_due'
  | 'open_task';

export type BusinessAlertCandidate = {
  kind: BusinessAlertKind;
  entityId: string;
  titleHe: string;
  dueDate: string;
  dedupeKey: string;
};

export type LeaseAlertInput = {
  id: string;
  end_date: string | null;
  option_notice_deadline?: string | null;
  annex_effective_date?: string | null;
  guarantee_expiry?: string | null;
  insurance_expiry?: string | null;
};

export type ScannerPrefs = {
  leadDays: number;
  today?: string;
};

function daysBetween(a: string, b: string): number {
  const t0 = Date.parse(`${a}T12:00:00Z`);
  const t1 = Date.parse(`${b}T12:00:00Z`);
  return Math.round((t1 - t0) / 86_400_000);
}

function withinLead(due: string, today: string, leadDays: number): boolean {
  const d = daysBetween(today, due);
  return d >= 0 && d <= leadDays;
}

/** Pure scan — no DB writes; production cron would call the same logic after approval. */
export function scanLeaseBusinessAlerts(leases: LeaseAlertInput[], prefs: ScannerPrefs): BusinessAlertCandidate[] {
  const today = prefs.today ?? businessTodayYmd();
  const lead = prefs.leadDays;
  const out: BusinessAlertCandidate[] = [];

  for (const lease of leases) {
    if (lease.end_date && withinLead(lease.end_date, today, lead)) {
      out.push({
        kind: 'lease_end',
        entityId: lease.id,
        titleHe: 'סיום חוזה מתקרב',
        dueDate: lease.end_date,
        dedupeKey: `lease_end:${lease.id}:${lease.end_date}`,
      });
    }
    if (lease.annex_effective_date && withinLead(lease.annex_effective_date, today, lead + 30)) {
      out.push({
        kind: 'annex_renewal_prep',
        entityId: lease.id,
        titleHe: 'הכנת נספח / חידוש',
        dueDate: lease.annex_effective_date,
        dedupeKey: `annex_prep:${lease.id}:${lease.annex_effective_date}`,
      });
    }
    if (lease.option_notice_deadline && withinLead(lease.option_notice_deadline, today, lead)) {
      out.push({
        kind: 'option_deadline',
        entityId: lease.id,
        titleHe: 'מועד מימוש אופציה',
        dueDate: lease.option_notice_deadline,
        dedupeKey: `option:${lease.id}:${lease.option_notice_deadline}`,
      });
    }
    if (lease.guarantee_expiry && withinLead(lease.guarantee_expiry, today, lead)) {
      out.push({
        kind: 'guarantee_expiry',
        entityId: lease.id,
        titleHe: 'פקיעת ערבות',
        dueDate: lease.guarantee_expiry,
        dedupeKey: `guarantee:${lease.id}:${lease.guarantee_expiry}`,
      });
    }
    if (lease.insurance_expiry && withinLead(lease.insurance_expiry, today, lead)) {
      out.push({
        kind: 'insurance_expiry',
        entityId: lease.id,
        titleHe: 'פקיעת ביטוח',
        dueDate: lease.insurance_expiry,
        dedupeKey: `insurance:${lease.id}:${lease.insurance_expiry}`,
      });
    }
  }

  return out;
}

export function dedupeBusinessAlerts(candidates: BusinessAlertCandidate[]): BusinessAlertCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((c) => {
    if (seen.has(c.dedupeKey)) return false;
    seen.add(c.dedupeKey);
    return true;
  });
}