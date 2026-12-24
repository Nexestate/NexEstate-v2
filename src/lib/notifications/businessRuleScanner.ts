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
  | 'open_task'
  | 'future_lease';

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
  start_date?: string | null;
  is_active?: boolean;
  terminated_date?: string | null;
  option_notice_deadline?: string | null;
  annex_effective_date?: string | null;
  future_rent_effective_date?: string | null;
  guarantee_expiry?: string | null;
  insurance_expiry?: string | null;
};

export type PaymentAlertInput = {
  id: string;
  lease_id: string | null;
  due_date: string;
  status: string;
};

export type TaskAlertInput = {
  id: string;
  due_date: string | null;
  status: string;
  title: string;
};

export type ServiceRequestAlertInput = {
  id: string;
  property_id: string;
  due_date: string | null;
  status: string;
  title: string;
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
    if (lease.future_rent_effective_date && withinLead(lease.future_rent_effective_date, today, lead + 14)) {
      out.push({
        kind: 'rent_change_future',
        entityId: lease.id,
        titleHe: 'שינוי עתידי בדמי שכירות',
        dueDate: lease.future_rent_effective_date,
        dedupeKey: `rent_future:${lease.id}:${lease.future_rent_effective_date}`,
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

export function scanOverduePayments(payments: PaymentAlertInput[], prefs: ScannerPrefs): BusinessAlertCandidate[] {
  const today = prefs.today ?? businessTodayYmd();
  return payments
    .filter((p) => p.status !== 'paid' && p.status !== 'cancelled' && p.due_date < today)
    .map((p) => ({
      kind: 'payment_overdue' as const,
      entityId: p.lease_id ?? p.id,
      titleHe: 'תשלום באיחור',
      dueDate: p.due_date,
      dedupeKey: `payment_overdue:${p.id}`,
    }));
}

export function scanServiceRequestsOverdue(
  requests: ServiceRequestAlertInput[],
  prefs: ScannerPrefs,
): BusinessAlertCandidate[] {
  const today = prefs.today ?? businessTodayYmd();
  return requests
    .filter((r) => r.status !== 'done' && r.status !== 'cancelled' && r.due_date && r.due_date < today)
    .map((r) => ({
      kind: 'maintenance_due' as const,
      entityId: r.id,
      titleHe: `קריאת שירות באיחור: ${r.title}`,
      dueDate: r.due_date!,
      dedupeKey: `service_overdue:${r.id}`,
    }));
}

export function scanMaintenanceTasks(tasks: TaskAlertInput[], prefs: ScannerPrefs): BusinessAlertCandidate[] {
  const today = prefs.today ?? businessTodayYmd();
  const lead = prefs.leadDays;
  return tasks
    .filter((t) => t.status !== 'done' && t.due_date && withinLead(t.due_date, today, lead))
    .map((t) => ({
      kind: t.title.includes('תחזוק') ? ('maintenance_due' as const) : ('open_task' as const),
      entityId: t.id,
      titleHe: t.title,
      dueDate: t.due_date!,
      dedupeKey: `task:${t.id}:${t.due_date}`,
    }));
}

export function scanFutureLeases(leases: LeaseAlertInput[], prefs: ScannerPrefs): BusinessAlertCandidate[] {
  const today = prefs.today ?? businessTodayYmd();
  const lead = prefs.leadDays;
  return leases
    .filter(
      (lease) =>
        Boolean(lease.start_date) &&
        !lease.terminated_date &&
        lease.is_active === false &&
        withinLead(lease.start_date!, today, lead),
    )
    .map((lease) => ({
      kind: 'future_lease' as const,
      entityId: lease.id,
      titleHe: 'חוזה עתידי נכנס לתוקף בקרוב',
      dueDate: lease.start_date!,
      dedupeKey: `future_lease:${lease.id}:${lease.start_date}`,
    }));
}

export function scanAllBusinessAlerts(input: {
  leases: LeaseAlertInput[];
  payments: PaymentAlertInput[];
  tasks: TaskAlertInput[];
  serviceRequests?: ServiceRequestAlertInput[];
  prefs: ScannerPrefs;
}): BusinessAlertCandidate[] {
  return dedupeBusinessAlerts([
    ...scanLeaseBusinessAlerts(input.leases, input.prefs),
    ...scanFutureLeases(input.leases, input.prefs),
    ...scanOverduePayments(input.payments, input.prefs),
    ...scanMaintenanceTasks(input.tasks, input.prefs),
    ...scanServiceRequestsOverdue(input.serviceRequests ?? [], input.prefs),
  ]);
}

export function dedupeBusinessAlerts(candidates: BusinessAlertCandidate[]): BusinessAlertCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((c) => {
    if (seen.has(c.dedupeKey)) return false;
    seen.add(c.dedupeKey);
    return true;
  });
}