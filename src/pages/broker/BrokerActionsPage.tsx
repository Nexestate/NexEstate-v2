import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { CalendarClock, FileSignature, Sparkles } from 'lucide-react';
import { canAccessAiLeaseImport } from '../../lib/roles';
import { daysUntilDate, overduePayments, pendingPayments } from '../../lib/brokerDashboardInsights';
import { fetchLeases, fetchPayments, fetchTasks } from '../../lib/services';
import { businessTodayYmd, formatBusinessDate } from '../../lib/datetimeIl';
import { buildLeaseAlerts } from '../../lib/leaseAlerts';
import { loadLeaseAlertLeadDays, loadLeaseAlertPrefs, visibleLeaseAlert } from '../../lib/leaseAlertPrefs';
import type { Lease, Payment, Task } from '../../types/domain';

type ActionItem = {
  id: string;
  title: string;
  detail: string;
  to: string;
  bucket: 'today' | 'week' | 'month';
};

function bucketForDays(days: number): ActionItem['bucket'] | null {
  if (days < 0) return 'today';
  if (days === 0) return 'today';
  if (days <= 7) return 'week';
  if (days <= 31) return 'month';
  return null;
}

export function BrokerActionsPage() {
  useSetPageHeader('מרכז פעולות', 'מה דורש טיפול היום, השבוע והחודש');
  const { user } = useAuth();
  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const today = businessTodayYmd();
  const alertPrefs = loadLeaseAlertPrefs(user?.id ?? '');
  const leadDays = loadLeaseAlertLeadDays(user?.id ?? '');

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    Promise.all([
      fetchLeases(user.id),
      fetchPayments().catch(() => [] as Payment[]),
      fetchTasks(user.id),
    ])
      .then(([leaseRows, paymentRows, taskRows]) => {
        setLeases(leaseRows);
        setPayments(paymentRows);
        setTasks(taskRows);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  const items = useMemo(() => {
    const next: ActionItem[] = [];
    for (const alert of buildLeaseAlerts({ leases, payments, horizonDays: leadDays })) {
      if (!visibleLeaseAlert(alert.id, alert.dueDate, today, alertPrefs, alert.daysUntil, leadDays)) continue;
      const bucket = bucketForDays(alert.daysUntil);
      if (!bucket) continue;
      next.push({
        id: alert.id,
        title: alert.title,
        detail: alert.detail,
        to: `/broker/leases?lease=${alert.leaseId}`,
        bucket,
      });
    }
    for (const payment of overduePayments(payments)) {
      next.push({
        id: `pay-overdue-${payment.id}`,
        title: 'תשלום באיחור',
        detail: `${payment.amount.toLocaleString('he-IL')} ₪`,
        to: '/broker/payments?focus=overdue',
        bucket: 'today',
      });
    }
    for (const payment of pendingPayments(payments)) {
      next.push({
        id: `pay-pending-${payment.id}`,
        title: 'תשלום ממתין',
        detail: `${payment.amount.toLocaleString('he-IL')} ₪`,
        to: '/broker/payments',
        bucket: 'week',
      });
    }
    for (const task of tasks.filter((row) => row.status !== 'done' && row.due_date)) {
      const days = daysUntilDate(task.due_date!);
      const bucket = bucketForDays(days);
      if (!bucket) continue;
      next.push({
        id: `task-${task.id}`,
        title: task.title,
        detail: formatBusinessDate(task.due_date!),
        to: '/broker/tasks',
        bucket,
      });
    }
    return next;
  }, [alertPrefs, leadDays, leases, payments, tasks, today]);

  const groups: Array<{ id: ActionItem['bucket']; title: string }> = [
    { id: 'today', title: 'היום' },
    { id: 'week', title: 'השבוע' },
    { id: 'month', title: 'החודש' },
  ];

  if (loading) return <p className="text-sm text-muted-foreground">טוען פעולות מורשות...</p>;
  if (items.length === 0) {
    return <EmptyState icon={CalendarClock} title="אין פעולות דחופות" description="אין חוזים, תשלומים או משימות בטווח הקרוב." />;
  }

  const monthPrefix = businessTodayYmd().slice(0, 7);
  const calendarRows = items.filter((item) => {
    if (item.id.includes('lease') || item.id.startsWith('notice-') || item.id.startsWith('renewal-') || item.id.startsWith('deposit-')) {
      const alert = buildLeaseAlerts({ leases, payments, horizonDays: 90 }).find((row) => row.id === item.id);
      return Boolean(alert?.dueDate?.startsWith(monthPrefix));
    }
    if (item.id.startsWith('task-')) {
      const task = tasks.find((row) => `task-${row.id}` === item.id);
      return Boolean(task?.due_date?.startsWith(monthPrefix));
    }
    return item.bucket !== 'month';
  });

  const quickLinks =
    user && canAccessAiLeaseImport(user.role)
      ? [
          { to: '/broker/lease-import', label: 'ייבוא חוזה חכם', icon: Sparkles },
          { to: '/broker/lease-drafts', label: 'טיוטות חוזים', icon: FileSignature },
        ]
      : [];

  return (
    <div className="space-y-4">
      {quickLinks.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>פעולות מהירות</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {quickLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"
              >
                <link.icon className="h-4 w-4 text-primary" />
                {link.label}
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>לוח החודש</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {calendarRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין מועדים רשומים לחודש הנוכחי.</p>
          ) : (
            calendarRows.map((item) => (
              <Link
                key={`cal-${item.id}`}
                to={item.to}
                className="flex items-center justify-between rounded-xl border border-border px-3 py-2 hover:bg-muted"
              >
                <span>
                  <span className="block text-sm font-semibold">{item.title}</span>
                  <span className="text-xs text-muted-foreground">{item.detail}</span>
                </span>
                <span className="text-xs text-primary">פתיחה</span>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
      {groups.map((group) => {
        const rows = items.filter((item) => item.bucket === group.id);
        return (
          <Card key={group.id}>
            <CardHeader>
              <CardTitle>{group.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">אין פריטים בטווח זה.</p>
              ) : (
                rows.map((item) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex items-center justify-between rounded-xl border border-border px-3 py-2 hover:bg-muted"
                  >
                    <span>
                      <span className="block text-sm font-semibold">{item.title}</span>
                      <span className="text-xs text-muted-foreground">{item.detail}</span>
                    </span>
                    <span className="text-xs text-primary">פתיחה</span>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
