import { businessTodayYmd } from './datetimeIl';
import type { Lease, Payment } from '../types/domain';

export type LeaseAlertKind =
  | 'lease_end'
  | 'option_deadline'
  | 'notice'
  | 'renewal_prep'
  | 'rent_due'
  | 'late_payment'
  | 'price_change'
  | 'cpi_update'
  | 'guarantee_expiry'
  | 'insurance_renewal'
  | 'deposit_return'
  | 'dated_obligation';

export type LeaseAlertItem = {
  id: string;
  kind: LeaseAlertKind;
  leaseId: string;
  title: string;
  detail: string;
  dueDate: string;
  daysUntil: number;
};

function daysBetween(fromYmd: string, toYmd: string): number {
  const from = Date.parse(`${fromYmd}T00:00:00+02:00`);
  const to = Date.parse(`${toYmd}T00:00:00+02:00`);
  return Math.round((to - from) / 86_400_000);
}

function addDays(ymd: string, days: number): string {
  const dt = new Date(`${ymd}T00:00:00+02:00`);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Derived reminders from stored lease dates. Does not write financial records. */
export function buildLeaseAlerts(input: {
  leases: Lease[];
  payments?: Payment[];
  today?: string;
  horizonDays?: number;
}): LeaseAlertItem[] {
  const today = input.today ?? businessTodayYmd();
  const horizon = input.horizonDays ?? 180;
  const items: LeaseAlertItem[] = [];

  for (const lease of input.leases) {
    if (!lease.end_date) continue;
    const endDays = daysBetween(today, lease.end_date);
    if (endDays <= horizon) {
      items.push({
        id: `lease-end-${lease.id}`,
        kind: 'lease_end',
        leaseId: lease.id,
        title: `סיום חוזה · ${lease.property_title ?? 'נכס'}`,
        detail: `${lease.tenant_name} · ${lease.end_date}`,
        dueDate: lease.end_date,
        daysUntil: endDays,
      });
    }
    const noticeDate = addDays(lease.end_date, -60);
    const noticeDays = daysBetween(today, noticeDate);
    if (noticeDays <= horizon && endDays >= -7) {
      items.push({
        id: `notice-${lease.id}`,
        kind: 'notice',
        leaseId: lease.id,
        title: `הודעה מוקדמת לחידוש · ${lease.tenant_name}`,
        detail: `מועד מוצע 60 יום לפני הסיום (${noticeDate}). יש לאשר לפני שליחה.`,
        dueDate: noticeDate,
        daysUntil: noticeDays,
      });
    }
    if (endDays <= 75 && endDays >= -7) {
      items.push({
        id: `renewal-${lease.id}`,
        kind: 'renewal_prep',
        leaseId: lease.id,
        title: `הכנת נספח חידוש · ${lease.tenant_name}`,
        detail: 'טיוטת נספח אפשרית לאחר אישור אנושי. אין חידוש אוטומטי.',
        dueDate: lease.end_date,
        daysUntil: endDays,
      });
    }
    const optionDeadline = lease.finance_hints?.lease_option_deadline;
    if (optionDeadline) {
      const optionDays = daysBetween(today, optionDeadline);
      if (optionDays <= horizon) {
        items.push({
          id: `option-${lease.id}`,
          kind: 'option_deadline',
          leaseId: lease.id,
          title: `מימוש אופציה · ${lease.tenant_name}`,
          detail: `מועד אחרון למימוש אופציה: ${optionDeadline}. אין מימוש אוטומטי.`,
          dueDate: optionDeadline,
          daysUntil: optionDays,
        });
      }
    }
    const cpiDate = lease.finance_hints?.indexation_review_date;
    if (cpiDate) {
      const cpiDays = daysBetween(today, cpiDate);
      if (cpiDays <= horizon) {
        items.push({
          id: `cpi-${lease.id}`,
          kind: 'cpi_update',
          leaseId: lease.id,
          title: `עדכון הצמדה · ${lease.tenant_name}`,
          detail: `מועד בדיקת הצמדה: ${cpiDate}. אין עדכון אוטומטי של דמי השכירות.`,
          dueDate: cpiDate,
          daysUntil: cpiDays,
        });
      }
    }
    if (lease.deposit != null && endDays <= 30) {
      items.push({
        id: `deposit-${lease.id}`,
        kind: 'deposit_return',
        leaseId: lease.id,
        title: `בדיקת החזר פיקדון · ${lease.tenant_name}`,
        detail: `פיקדון רשום ${lease.deposit.toLocaleString('he-IL')} ₪. אין החזר אוטומטי.`,
        dueDate: lease.end_date,
        daysUntil: endDays,
      });
    }
  }

  for (const payment of input.payments ?? []) {
    if (payment.status === 'overdue') {
      items.push({
        id: `late-${payment.id}`,
        kind: 'late_payment',
        leaseId: payment.lease_id ?? payment.id,
        title: 'פיגור בתשלום',
        detail: `${payment.amount.toLocaleString('he-IL')} ₪`,
        dueDate: payment.due_date ?? today,
        daysUntil: payment.due_date ? daysBetween(today, payment.due_date) : -1,
      });
    } else if (payment.status === 'pending' && payment.due_date) {
      const dueDays = daysBetween(today, payment.due_date);
      if (dueDays <= horizon) {
        items.push({
          id: `rent-due-${payment.id}`,
          kind: 'rent_due',
          leaseId: payment.lease_id ?? payment.id,
          title: 'מועד תשלום שכירות',
          detail: `${payment.amount.toLocaleString('he-IL')} ₪ · ${payment.due_date}`,
          dueDate: payment.due_date,
          daysUntil: dueDays,
        });
      }
    }
  }

  return items.sort((a, b) => a.daysUntil - b.daysUntil);
}
