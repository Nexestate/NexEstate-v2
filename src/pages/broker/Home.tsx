import {
  Building2,
  Banknote,
  ClipboardList,
  FileSignature,
  FileWarning,
  LayoutList,
  TrendingUp,
  Users,
  AlertTriangle,
  DoorOpen,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageSection } from '../../components/ui/PageSection';
import { PageSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { IncomeByPropertyChart } from '../../components/dashboard/IncomeByPropertyChart';
import {
  activeLeases,
  contractMonthlyIncome,
  daysUntilDate,
  incomeByProperty,
  overduePayments,
  pendingPayments,
  sumPaymentAmounts,
  vacantUnitsFromProperties,
} from '../../lib/brokerDashboardInsights';
import { leasesRequiringAttention } from '../../lib/brokerMetrics';
import {
  fetchBrokerDashboardStats,
  fetchLeases,
  fetchManagedPropertySidebar,
  fetchPayments,
  fetchProperty,
  fetchSigningLinks,
  fetchTasks,
} from '../../lib/services';
import { fetchSharedWithUser } from '../../lib/services/sharedPropertiesService';
import { formatCurrency, getOccupancyPercent } from '../../lib/utils';
import type { Payment, PropertyWithUnits } from '../../types/domain';
import type { SigningLink, Task } from '../../types/domain';
import { SIGNING_STATUS_LABELS, TASK_PRIORITY_COLORS, TASK_PRIORITY_LABELS } from '../../types/domain';

type AttentionItem = {
  id: string;
  title: string;
  detail: string;
  to: string;
};

export function BrokerHome() {
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { showIncludingVat, modeLabel, formatPropertyIncome } = useRentDisplay();
  const [stats, setStats] = useState({
    properties: 0,
    units: 0,
    occupiedUnits: 0,
    tenants: 0,
    clients: 0,
    leads: 0,
    tasks: 0,
    monthlyIncome: 0,
    occupancyPercent: 0,
    myListings: 0,
  });
  const [properties, setProperties] = useState<PropertyWithUnits[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [links, setLinks] = useState<SigningLink[]>([]);
  const [leases, setLeases] = useState<import('../../types/domain').Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  const isSharedOnlyRole = user?.role === 'partner' || user?.role === 'manager';

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);

    if (isSharedOnlyRole) {
      void fetchSharedWithUser(user.id)
        .then((shared) => Promise.all(shared.map((s) => fetchProperty(s.id))))
        .then((props) => {
          setProperties(props.filter((p): p is PropertyWithUnits => Boolean(p)));
        })
        .catch((err) => {
          console.error('[BrokerHome] shared properties load failed', err);
        })
        .finally(() => setLoading(false));
      return;
    }

    Promise.all([
      fetchBrokerDashboardStats(user.id),
      fetchManagedPropertySidebar(user.id),
      fetchTasks(user.id),
      fetchSigningLinks(user.id),
      fetchLeases(user.id),
      fetchPayments(),
    ]).then(([s, { properties: props }, t, l, leaseRows, paymentRows]) => {
      setStats(s);
      setProperties(props);
      setTasks(t);
      setLinks(l);
      setLeases(leaseRows);
      setPayments(paymentRows);
      setLoading(false);
    });
  }, [isSharedOnlyRole, user?.id]);

  const displayedMonthlyIncome = useMemo(
    () => contractMonthlyIncome(leases, showIncludingVat),
    [leases, showIncludingVat],
  );

  const incomeBuckets = useMemo(
    () => incomeByProperty(leases, properties, showIncludingVat),
    [leases, properties, showIncludingVat],
  );

  const expiringLeases = useMemo(() => leasesRequiringAttention(leases).slice(0, 8), [leases]);
  const paymentsTracked = payments.length > 0;
  const overdue = useMemo(() => overduePayments(payments), [payments]);
  const pendingPay = useMemo(() => pendingPayments(payments), [payments]);
  const vacantUnits = useMemo(() => vacantUnitsFromProperties(properties), [properties]);
  const activeLeaseCount = useMemo(() => activeLeases(leases).length, [leases]);

  const upcomingTasks = tasks.filter((t) => t.status !== 'done').slice(0, 3);
  const pendingAgreements = links.filter((l) => l.status === 'pending' || l.status === 'sent');

  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    if (pendingAgreements.length > 0) {
      items.push({
        id: 'agreements',
        title: `${pendingAgreements.length} הסכמים ממתינים לחתימה`,
        detail: 'שלחו תזכורת או פתחו את קישור החתימה',
        to: '/broker/agreements',
      });
    }
    const openTasks = tasks.filter((t) => t.status !== 'done');
    if (openTasks.length > 0) {
      items.push({
        id: 'tasks',
        title: `${openTasks.length} משימות פתוחות`,
        detail: 'טפלו במשימות הקרובות כדי לא לפספס מעקב',
        to: '/broker/tasks',
      });
    }
    if (stats.properties === 0 && !isSharedOnlyRole) {
      items.push({
        id: 'property',
        title: 'אין נכס מנוהל עדיין',
        detail: 'הוסיפו נכס כדי לנהל שוכרים, הסכמים ותשלומים במקום אחד',
        to: '/broker/properties',
      });
    }
    return items.slice(0, 3);
  }, [isSharedOnlyRole, pendingAgreements.length, stats.properties, tasks]);

  if (loading) return <PageSkeleton />;

  if (isSharedOnlyRole) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-page-title">לוח בקרה</h2>
          <p className="text-meta mt-1">נכסים ששותפו איתך</p>
        </div>
        <StatCardGrid className="lg:grid-cols-2">
          <StatCard label="נכסים ששותפו" value={properties.length} icon={Building2} color="#3b82f6" to="/broker/properties" />
        </StatCardGrid>
        {properties.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>הנכסים שלך</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {properties.map((property) => (
                <Link
                  key={property.id}
                  to={`/broker/properties/${property.id}`}
                  className="rounded-xl border border-border p-4 transition-colors hover:border-primary/40"
                >
                  <h3 className="font-semibold">{property.title}</h3>
                  <p className="text-meta">{property.city}</p>
                  <p className="mt-2 text-sm text-primary">צפייה בנכס ←</p>
                </Link>
              ))}
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={Building2}
            title="אין נכסים משותפים עדיין"
            description="לאחר קבלת הזמנה והתחברות מחדש, הנכס יופיע כאן."
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <p className="text-meta text-sm">סקירת תיק נכסים · נתונים בזמן אמת מהמערכת</p>

      {attention.length > 0 && (
        <PageSection className="border-warning/40 bg-warning/5">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-warning/20 text-warning ring-1 ring-warning/35">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-page-title">דורש תשומת לב עכשיו</h2>
              <p className="text-meta">טיפול מהיר בפריטים הקריטיים ביותר</p>
            </div>
          </div>
          <div className="space-y-3">
            {attention.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="flex items-start justify-between gap-4 rounded-2xl border border-border/90 bg-card/80 p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
              >
                <div>
                  <p className="text-lg font-semibold">{item.title}</p>
                  <p className="text-meta mt-1">{item.detail}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-primary">פתח ←</span>
              </Link>
            ))}
          </div>
        </PageSection>
      )}

      <StatCardGrid>
        <StatCard
          label="נכסים מנוהלים"
          value={stats.properties}
          subtitle={`${stats.occupiedUnits}/${stats.units} יחידות תפוסות`}
          icon={Building2}
          color="#3b82f6"
          to="/broker/properties"
        />
        <StatCard
          label="תפוסה"
          value={`${stats.occupancyPercent}%`}
          subtitle={`${vacantUnits} פנויות`}
          icon={DoorOpen}
          color="#14b8a6"
          to="/broker/units"
        />
        <StatCard
          label="שוכרים עם חוזה פעיל"
          value={stats.tenants}
          icon={Users}
          color="#f59e0b"
          to="/broker/tenants"
        />
        <StatCard
          label="חוזים פעילים"
          value={activeLeaseCount}
          subtitle={`${expiringLeases.length} לטיפול (±90 יום)`}
          icon={LayoutList}
          color="#8b5cf6"
          to="/broker/tenants?list=leases"
        />
        <StatCard label="לידים" value={stats.leads} icon={TrendingUp} color="#14b8a6" to="/broker/leads" />
        <StatCard
          label="משימות פתוחות"
          value={tasks.filter((t) => t.status !== 'done').length}
          icon={ClipboardList}
          color="#f59e0b"
          to="/broker/tasks"
        />
      </StatCardGrid>

      <Card className="overflow-hidden border-success/30">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-success/10 text-success">
              <Banknote className="h-6 w-6" />
            </span>
            <div>
              <p className="text-meta">הכנסות חודשיות ({modeLabel})</p>
              <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatCurrency(displayedMonthlyIncome)}</p>
            </div>
          </div>
          <div className="text-start sm:text-end">
            <p className="text-meta">תפוסה</p>
            <p className="text-3xl font-bold text-success">{stats.occupancyPercent}%</p>
          </div>
        </CardContent>
        <div className="h-2 bg-muted">
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${stats.occupancyPercent}%` }} />
        </div>
      </Card>

      <div className="grid gap-8 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>הכנסה לפי נכס</CardTitle>
          </CardHeader>
          <CardContent>
            <IncomeByPropertyChart buckets={incomeBuckets} modeLabel={modeLabel} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>חוזים לטיפול (±90 יום)</CardTitle>
            <Link to="/broker/leases?filter=renewal" className="text-link text-sm hover:underline">
              כל החוזים
            </Link>
          </CardHeader>
          <CardContent>
            {expiringLeases.length === 0 ? (
              <EmptyState
                icon={FileWarning}
                title="אין חוזים בטווח הטיפול (±90 יום)"
                className="py-6"
              />
            ) : (
              <ul className="space-y-2">
                {expiringLeases.map((lease) => (
                  <li
                    key={lease.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{lease.tenant_name}</p>
                      <p className="text-meta truncate text-xs">
                        {lease.property_title} · יח׳ {lease.unit_number ?? '—'}
                      </p>
                    </div>
                    <Badge variant={daysUntilDate(lease.end_date) < 0 ? 'destructive' : 'warning'}>
                      {daysUntilDate(lease.end_date) < 0
                        ? `פג לפני ${Math.abs(daysUntilDate(lease.end_date))} ימים`
                        : `${daysUntilDate(lease.end_date)} ימים`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>תשלומים שדורשים טיפול</CardTitle>
            <Link to="/broker/payments" className="text-link text-sm hover:underline">
              כל התשלומים
            </Link>
          </CardHeader>
          <CardContent>
            {!paymentsTracked ? (
              <EmptyState
                icon={Banknote}
                title="אין נתוני תשלום במערכת"
                description="לא ניתן להציג חובות או יתרות עד שיווצרו רשומות תשלום."
                className="py-6"
              />
            ) : overdue.length === 0 && pendingPay.length === 0 ? (
              <EmptyState
                icon={Banknote}
                title="אין תשלומים באיחור או ממתינים"
                description="לפי הרשומות הקיימות — אין פריטים הדורשים טיפול כעת."
                className="py-6"
              />
            ) : (
              <div className="space-y-3">
                {overdue.length > 0 && (
                  <p className="text-sm font-semibold text-destructive">
                    באיחור: {formatCurrency(sumPaymentAmounts(overdue))} · {overdue.length} שורות
                  </p>
                )}
                {pendingPay.length > 0 && (
                  <p className="text-meta text-sm">ממתינים לאימות: {pendingPay.length}</p>
                )}
                <ul className="max-h-48 space-y-2 overflow-y-auto">
                  {[...overdue, ...pendingPay].slice(0, 6).map((p) => (
                    <li
                      key={p.id}
                      className="flex justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
                    >
                      <span className="truncate">{p.tenant_name}</span>
                      <span className="shrink-0 font-medium">{formatCurrency(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>משימות קרובות</CardTitle>
            <Link to="/broker/tasks" className="text-sm text-primary hover:underline">הכל ←</Link>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="אין משימות קרובות"
                description="צרו משימה כדי לעקוב אחרי שיחות, חוזים או גבייה."
                actionLabel="משימה חדשה"
                onAction={() => openQuickAdd('task')}
                className="py-6"
              />
            ) : (
              <div className="space-y-2">
                {upcomingTasks.map((task) => (
                  <div key={task.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                    <ClipboardList className="h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{task.title}</p>
                      {task.due_date && (
                        <p className="text-meta">
                          {new Date(task.due_date).toLocaleDateString('he-IL')}
                        </p>
                      )}
                    </div>
                    <Badge
                      style={{ backgroundColor: `${TASK_PRIORITY_COLORS[task.priority]}1f`, color: TASK_PRIORITY_COLORS[task.priority] }}
                    >
                      {TASK_PRIORITY_LABELS[task.priority]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>נכסים מנוהלים</CardTitle>
            <Link to="/broker/properties" className="text-sm text-primary hover:underline">הכל ←</Link>
          </CardHeader>
          <CardContent>
            {properties.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="אין נכסים מנוהלים"
                description="הוסיפו נכס ראשון — משם מנהלים שוכרים, הסכמים ותשלומים."
                actionLabel="הוסף נכס"
                onAction={() => openQuickAdd('property')}
                className="py-6"
              />
            ) : (
              <div className="space-y-3">
                {properties.slice(0, 4).map((property) => {
                  const occupancy = getOccupancyPercent(property.occupiedUnits, property.totalUnits);
                  return (
                    <Link
                      key={property.id}
                      to={`/broker/properties/${property.id}`}
                      className="flex items-center gap-4 rounded-xl border border-border p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <Building2 className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{property.title}</p>
                        <p className="text-meta">
                          {property.occupiedUnits}/{property.totalUnits} מושכרות •{' '}
                          {formatPropertyIncome(
                            leases,
                            property.id,
                            property.monthlyIncome,
                            property.units,
                          )}
                          /חודש
                        </p>
                      </div>
                      <Badge variant="success">{occupancy}%</Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>קישורי חתימה אחרונים</CardTitle>
          <Button size="sm" variant="outline" onClick={() => openQuickAdd('agreement')}>
            קישור חדש
          </Button>
        </CardHeader>
        <CardContent>
          {links.length === 0 ? (
            <EmptyState
              icon={FileSignature}
              title="אין קישורי חתימה"
              description="צרו קישור מאובטח ללקוח או שוכר — הסטטוס יופיע כאן."
              actionLabel="צור הסכם"
              onAction={() => openQuickAdd('agreement')}
              className="py-6"
            />
          ) : (
            <div className="space-y-2">
              {links.slice(0, 4).map((link) => (
                <div key={link.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div className="flex items-center gap-3">
                    <FileSignature className="h-4 w-4 text-primary" />
                    <div>
                      <p className="font-medium">{link.client_name}</p>
                      <p className="text-meta">{link.client_phone}</p>
                    </div>
                  </div>
                  <Badge variant={link.status === 'signed' ? 'success' : 'warning'}>
                    {SIGNING_STATUS_LABELS[link.status]}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
