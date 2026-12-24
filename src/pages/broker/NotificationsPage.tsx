import {
  AlertCircle,
  Banknote,
  Bell,
  Building2,
  Check,
  FileSignature,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageLoader } from '../../components/ui/PageLoader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import {
  fetchNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import type { AppNotification, Lease } from '../../types/domain';
import { cn } from '../../lib/utils';
import { fetchLeases } from '../../lib/services';
import { buildLeaseAlerts } from '../../lib/leaseAlerts';
import {
  LEASE_ALERT_LEAD_DAY_OPTIONS,
  loadLeaseAlertLeadDays,
  loadLeaseAlertPrefs,
  markLeaseAlertDone,
  saveLeaseAlertLeadDays,
  snoozeLeaseAlert,
  visibleLeaseAlert,
} from '../../lib/leaseAlertPrefs';
import { fetchAccessiblePropertyIds, fetchPayments, fetchTasks } from '../../lib/services';
import { fetchServiceRequestsForProperties } from '../../lib/services/serviceRequestsService';
import { businessTodayYmd } from '../../lib/datetimeIl';
import type { Payment } from '../../types/domain';
import { scanAllBusinessAlerts } from '../../lib/notifications/businessRuleScanner';
import { businessAlertDeepLink } from '../../lib/notifications/businessAlertLinks';
import type { Task } from '../../types/domain';

const TYPE_ICONS: Record<string, typeof Building2> = {
  lease: Building2,
  payment: Banknote,
  signature: FileSignature,
  lead: User,
  alert: AlertCircle,
};

const SEVERITY_STYLES = {
  critical: 'border-destructive/30 bg-destructive/5',
  warning: 'border-warning/30 bg-warning/5',
  info: 'border-primary/30 bg-primary/5',
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'לפני פחות משעה';
  if (hours < 24) return `לפני ${hours} שעות`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'לפני יום' : `לפני ${days} ימים`;
}

export function NotificationsPage() {
  useSetPageHeader('מרכז התראות');
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');
  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [serviceRequests, setServiceRequests] = useState<Array<{ id: string; property_id: string; due_date: string | null; status: string; title: string }>>([]);
  const [alertPrefs, setAlertPrefs] = useState(() => loadLeaseAlertPrefs(user?.id ?? ''));
  const [leadDays, setLeadDays] = useState(() => loadLeaseAlertLeadDays(user?.id ?? ''));
  const { data: notifications, loading, error, setData, reload } = useAsyncData(
    () => fetchNotifications(user?.id),
    [user?.id],
  );

  useEffect(() => {
    if (!user?.id) return;
    void fetchLeases(user.id).then(setLeases).catch(() => setLeases([]));
    void fetchPayments().then(setPayments).catch(() => setPayments([]));
    void fetchTasks(user.id).then(setTasks).catch(() => setTasks([]));
    void fetchAccessiblePropertyIds(user.id, user.role)
      .then((ids) => fetchServiceRequestsForProperties(ids))
      .then((result) =>
        setServiceRequests(
          result.orders.map((row) => ({
            id: row.id,
            property_id: row.propertyId,
            due_date: null,
            status: row.status,
            title: row.title,
          })),
        ),
      )
      .catch(() => setServiceRequests([]));
    setAlertPrefs(loadLeaseAlertPrefs(user.id));
    setLeadDays(loadLeaseAlertLeadDays(user.id));
  }, [user?.id]);

  const today = businessTodayYmd();
  const leaseAlerts = buildLeaseAlerts({ leases, payments, horizonDays: leadDays }).filter((alert) =>
    visibleLeaseAlert(alert.id, alert.dueDate, today, alertPrefs, alert.daysUntil, leadDays),
  );

  const businessScan = useMemo(
    () =>
      scanAllBusinessAlerts({
        leases: leases.map((l) => ({
          id: l.id,
          end_date: l.end_date,
          start_date: l.start_date,
          is_active: l.is_active,
          terminated_date: l.terminated_date ?? null,
        })),
        payments: payments.map((p) => ({
          id: p.id,
          lease_id: p.lease_id ?? null,
          due_date: p.due_date,
          status: p.status,
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          due_date: t.due_date ?? null,
          status: t.status,
          title: t.title,
        })),
        serviceRequests,
        prefs: { leadDays, today },
      }),
    [leases, payments, tasks, serviceRequests, leadDays, today],
  );

  if (loading) return <PageLoader />;
  if (error) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="שגיאה בטעינת התראות"
        description={error}
      />
    );
  }

  const list = notifications ?? [];

  const unread = getUnreadCount(list);
  const filtered = list.filter((n) => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'all') return true;
    return n.type === filter;
  });

  const handleRead = async (n: AppNotification) => {
    await markNotificationRead(n.id);
    setData(list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(user?.id);
    reload();
  };

  const stats = {
    lease: list.filter((n) => n.type === 'lease').length,
    payment: list.filter((n) => n.type === 'payment').length,
    signature: list.filter((n) => n.type === 'signature').length,
    read: list.filter((n) => n.is_read).length,
  };

  return (
    <div className="workspace-page-stack">
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — ההתראות במסך זה אינן נתוני פרודקשן.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {unread > 0 && <Badge variant="destructive">{unread} חדשות</Badge>}
        <Button variant="outline" size="sm" onClick={handleMarkAll}>
          <Check className="h-4 w-4" />
          סמן הכל כנקרא
        </Button>
      </div>

      <div className="workspace-kpi-rail">
        {[
          { label: 'חוזים', value: stats.lease, icon: Building2 },
          { label: 'תשלומים', value: stats.payment, icon: Banknote },
          { label: 'חתימות', value: stats.signature, icon: FileSignature },
          { label: 'נקראו', value: stats.read, icon: Check },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-3 py-4">
              <Icon className="h-5 w-5 text-primary" />
              <div>
                <div className="text-xl font-bold">{value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {businessScan.length > 0 ? (
        <Card className="border-primary/20">
          <CardContent className="space-y-2 py-4">
            <p className="font-medium">התראות עסקיות מנתונים חיים</p>
            <p className="text-sm text-muted-foreground">
              סיום חוזים, תשלומים חסרים, משימות, קריאות שירות וחוזים עתידיים. אין שליחה חיצונית ואין cron.
            </p>
            {businessScan.slice(0, 6).map((row) => (
              <div
                key={row.dedupeKey}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium">{row.titleHe}</p>
                  <p className="text-xs text-muted-foreground">מועד {row.dueDate}</p>
                </div>
                <Link
                  to={businessAlertDeepLink(row.kind, row.entityId)}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  פתיחת רשומה
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {leaseAlerts.length > 0 ? (
        <Card>
          <CardContent className="space-y-2 py-4">
            <p className="font-medium">התראות חוזה מחושבות</p>
            <p className="text-sm text-muted-foreground">נגזרות ממועדי החוזה. אין חידוש, חיוב או שליחה אוטומטית.</p>
            <label className="block text-sm">
              התראה מראש
              <select
                className="mt-1 h-10 w-full max-w-xs rounded-lg border border-border bg-background px-3"
                value={leadDays}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setLeadDays(next);
                  if (user?.id) saveLeaseAlertLeadDays(user.id, next);
                }}
              >
                {LEASE_ALERT_LEAD_DAY_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    {days} ימים
                  </option>
                ))}
              </select>
            </label>
            {leaseAlerts.slice(0, 8).map((alert) => (
              <div key={alert.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{alert.title}</p>
                  <p className="text-xs text-muted-foreground">{alert.detail}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => user?.id && setAlertPrefs(snoozeLeaseAlert(user.id, alert.id, alert.dueDate))}
                  >
                    דחייה למועד
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => user?.id && setAlertPrefs(markLeaseAlertDone(user.id, alert.id))}
                  >
                    בוצע
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Tabs
        tabs={[
          { id: 'all', label: 'הכל', count: list.length },
          { id: 'unread', label: 'לא נקראו', count: unread },
          { id: 'lease', label: 'חוזים' },
          { id: 'payment', label: 'תשלומים' },
          { id: 'signature', label: 'חתימות' },
          { id: 'lead', label: 'לידים' },
        ]}
        active={filter}
        onChange={setFilter}
      />

      <div className="space-y-3">
        {filtered.length === 0 && (
          <EmptyState
            icon={Bell}
            title="אין התראות"
            description="כשיתווספו חוזים, תשלומים או לידים חדשים — הם יופיעו כאן."
          />
        )}
        {filtered.map((n) => {
          const Icon = TYPE_ICONS[n.type] ?? AlertCircle;
          return (
            <div
              key={n.id}
              className={cn(
                'flex gap-4 rounded-xl border p-4 transition-colors',
                SEVERITY_STYLES[n.severity],
                !n.is_read && 'ring-1 ring-primary/20',
              )}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {!n.is_read && (
                      <Badge variant="destructive" className="mb-1 text-[10px]">חדש</Badge>
                    )}
                    <p className="font-medium">{n.title}</p>
                    <p className="text-sm text-muted-foreground">{n.message}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                {!n.is_read && (
                  <Button variant="ghost" size="icon" onClick={() => handleRead(n)}>
                    <Check className="h-4 w-4" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="text-muted-foreground">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
