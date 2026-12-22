import {
  Building2,
  Banknote,
  ClipboardList,
  FileSignature,
  FileWarning,
  LayoutList,
  TrendingUp,
  Users,
  DoorOpen,
  Plus,
  UserPlus,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AttentionStrip } from '../../components/dashboard/AttentionStrip';
import { BrokerDashboardHero } from '../../components/dashboard/BrokerDashboardHero';
import { ManagedPropertyCard } from '../../components/broker/ManagedPropertyCard';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ForwardLinkText } from '../../components/ui/ForwardLinkText';
import { PageSection } from '../../components/ui/PageSection';
import { PageSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { isTenantPortalEnabled } from '../../lib/productCapabilities';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
const IncomeByPropertyChart = lazy(() =>
  import('../../components/dashboard/IncomeByPropertyChart').then((m) => ({
    default: m.IncomeByPropertyChart,
  })),
);
import {
  activeLeases,
  contractMonthlyIncome,
  daysUntilDate,
  incomeByProperty,
  overduePayments,
  pendingPayments,
  openTasksCount,
  sumPaymentAmounts,
  vacantUnitsFromProperties,
} from '../../lib/brokerDashboardInsights';
import {
  leasesEndingInFuture,
  leasesExpiredStillActive,
  leasesForDashboardAttention,
} from '../../lib/brokerMetrics';
import { occupancyExceptions } from '../../lib/occupancyModel';
import {
  globalUnitsFilterHref,
  leasesFilterHref,
  paymentsFilterHref,
  tasksFilterHref,
  tenantsFilterHref,
  agreementsFilterHref,
  leadsFilterHref,
} from '../../lib/workspaceFilterParams';
import {
  fetchBrokerDashboardStats,
  fetchManagedPropertySidebar,
} from '../../lib/services/brokerStatsService';
import {
  fetchLeases,
  fetchPayments,
  fetchProperty,
  fetchSigningLinks,
  fetchTasks,
} from '../../lib/services';
import { fetchSharedWithUser } from '../../lib/services/sharedPropertiesService';
import { formatBusinessDate } from '../../lib/datetimeIl';
import {
  readDashboardWidgets,
  writeDashboardWidgets,
  type DashboardWidgets,
} from '../../lib/dashboardPreferences';
import { loadRemoteDashboardWidgets, saveRemoteDashboardWidgets } from '../../lib/dashboardPreferencesRemote';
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
  useSetPageHeader('לוח בקרה', undefined, { showRentVat: true });
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { showIncludingVat, modeLabel, formatPropertyIncome } = useRentDisplay();
  const [searchParams, setSearchParams] = useSearchParams();
  const [widgets, setWidgets] = useState<DashboardWidgets>(() => readDashboardWidgets(user?.id));
  const widgetsDirty = useRef(false);
  const portfolioPropertyId = searchParams.get('property') ?? '';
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
    widgetsDirty.current = false;
    setWidgets(readDashboardWidgets(user?.id));
    if (!user?.id) return;
    let cancelled = false;
    void loadRemoteDashboardWidgets().then((remote) => {
      if (cancelled || widgetsDirty.current || !remote) return;
      setWidgets(remote);
      writeDashboardWidgets(user.id, remote);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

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
      fetchPayments().catch((err) => {
        console.warn('[BrokerHome] payments load failed', err);
        return [] as Awaited<ReturnType<typeof fetchPayments>>;
      }),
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

  const setPortfolioProperty = (id: string) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('property', id);
    else next.delete('property');
    setSearchParams(next, { replace: true });
  };

  const scopedProperties = useMemo(
    () =>
      portfolioPropertyId
        ? properties.filter((p) => p.id === portfolioPropertyId)
        : properties,
    [portfolioPropertyId, properties],
  );

  const scopedLeases = useMemo(
    () =>
      portfolioPropertyId
        ? leases.filter((l) => l.property_id === portfolioPropertyId)
        : leases,
    [leases, portfolioPropertyId],
  );

  const scopedPayments = useMemo(
    () =>
      portfolioPropertyId
        ? payments.filter((p) => p.property_id === portfolioPropertyId)
        : payments,
    [payments, portfolioPropertyId],
  );

  const portfolioStats = useMemo(() => {
    const units = scopedProperties.reduce((sum, p) => sum + (p.totalUnits ?? 0), 0);
    const occupiedUnits = scopedProperties.reduce((sum, p) => sum + (p.occupiedUnits ?? 0), 0);
    const tenantIds = new Set(
      activeLeases(scopedLeases)
        .map((l) => l.tenant_id)
        .filter(Boolean),
    );
    return {
      properties: scopedProperties.length,
      units,
      occupiedUnits,
      tenants: tenantIds.size,
      occupancyPercent: getOccupancyPercent(occupiedUnits, units),
    };
  }, [scopedLeases, scopedProperties]);

  const displayedMonthlyIncome = useMemo(
    () => contractMonthlyIncome(scopedLeases, showIncludingVat),
    [scopedLeases, showIncludingVat],
  );

  const collectedActual = useMemo(
    () => sumPaymentAmounts(scopedPayments.filter((p) => p.status === 'paid')),
    [scopedPayments],
  );

  const incomeBuckets = useMemo(
    () => incomeByProperty(scopedLeases, scopedProperties, showIncludingVat),
    [scopedLeases, scopedProperties, showIncludingVat],
  );

  const attentionLeases = useMemo(
    () => leasesForDashboardAttention(scopedLeases),
    [scopedLeases],
  );
  const expiredOpenLeases = useMemo(
    () => leasesExpiredStillActive(scopedLeases),
    [scopedLeases],
  );
  const endingSoonLeases = useMemo(
    () => leasesEndingInFuture(scopedLeases, 90),
    [scopedLeases],
  );
  const occupancyIssues = useMemo(
    () => occupancyExceptions(scopedProperties.flatMap((p) => p.units), scopedLeases),
    [scopedProperties, scopedLeases],
  );
  const paymentsTracked = scopedPayments.length > 0;
  const overdue = useMemo(() => overduePayments(scopedPayments), [scopedPayments]);
  const pendingPay = useMemo(() => pendingPayments(scopedPayments), [scopedPayments]);
  const vacantUnits = useMemo(() => vacantUnitsFromProperties(scopedProperties), [scopedProperties]);
  const activeLeaseCount = useMemo(() => activeLeases(scopedLeases).length, [scopedLeases]);
  const openTasks = useMemo(() => openTasksCount(tasks), [tasks]);

  const portfolioHeadline = useMemo(() => {
    if (portfolioPropertyId) {
      return scopedProperties[0]?.title ?? 'נכס מסונן';
    }
    if (properties.length === 1) return properties[0]!.title;
    if (properties.length === 0) return 'תיק נכסים';
    return `${properties.length} נכסים מנוהלים`;
  }, [portfolioPropertyId, properties, scopedProperties]);

  const portfolioSubline = useMemo(() => {
    if (loading) return null;
    if (properties.length === 0) return null;
    if (portfolioPropertyId || properties.length === 1) {
      return 'נכס מנוהל אחד · נתונים מסוכמים לנכס זה';
    }
    return `סיכום לכל התיק · ${portfolioStats.units} יחידות · ${portfolioStats.tenants} שוכרים פעילים`;
  }, [loading, portfolioPropertyId, portfolioStats.tenants, portfolioStats.units, properties.length]);

  const portfolioWorkspaceHref = useMemo(() => {
    const id =
      portfolioPropertyId || (properties.length === 1 ? properties[0]?.id : undefined);
    return id ? `/broker/properties/${id}` : null;
  }, [portfolioPropertyId, properties]);

  const kpiPropertyScope = portfolioPropertyId || undefined;

  const upcomingTasks = tasks.filter((t) => t.status !== 'done').slice(0, 3);
  const pendingAgreements = links.filter((l) => l.status === 'pending' || l.status === 'sent');

  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    if (expiredOpenLeases.length > 0) {
      items.push({
        id: 'expired-leases',
        title:
          expiredOpenLeases.length === 1
            ? 'חוזה פעיל אחד שפג'
            : `${expiredOpenLeases.length} חוזים פעילים שפגו`,
        detail: 'נדרשת החלטה עסקית — אין סגירה אוטומטית',
        to: leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'expired' }),
      });
    }
    if (endingSoonLeases.length > 0) {
      items.push({
        id: 'leases',
        title:
          endingSoonLeases.length === 1
            ? 'חוזה אחד מסתיים בתוך 90 יום'
            : `${endingSoonLeases.length} חוזים מסתיימים בתוך 90 יום`,
        detail: 'חידוש, הארכה או סיום',
        to: leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'ending' }),
      });
    }
    if (occupancyIssues.length > 0) {
      items.push({
        id: 'occupancy',
        title:
          occupancyIssues.length === 1
            ? 'חריג תפוסה אחד'
            : `${occupancyIssues.length} חריגי תפוסה`,
        detail: 'סתירת סטטוס או חוזה פתוח — ללא תיקון אוטומטי',
        to: globalUnitsFilterHref(kpiPropertyScope ?? null, 'occupied'),
      });
    }
    if (paymentsTracked && overdue.length > 0) {
      items.push({
        id: 'overdue',
        title: `${overdue.length} תשלומים באיחור`,
        detail: formatCurrency(sumPaymentAmounts(overdue)),
        to: paymentsFilterHref(kpiPropertyScope, 'overdue'),
      });
    }
    if (pendingAgreements.length > 0) {
      items.push({
        id: 'agreements',
        title: `${pendingAgreements.length} הסכמים לחתימה`,
        detail: 'שלחו תזכורת',
        to: agreementsFilterHref({ propertyId: kpiPropertyScope, pendingOnly: true }),
      });
    }
    const openTaskRows = tasks.filter((t) => t.status !== 'done');
    if (openTaskRows.length > 0) {
      items.push({
        id: 'tasks',
        title: `${openTaskRows.length} משימות פתוחות`,
        detail: 'מעקב CRM',
        to: tasksFilterHref({ propertyId: kpiPropertyScope, status: 'not_done' }),
      });
    }
    if (stats.properties === 0 && !isSharedOnlyRole) {
      items.push({
        id: 'property',
        title: 'הוספת נכס ראשון',
        detail: 'התחלת ניהול תיק',
        to: '/broker/properties',
      });
    }
    return items.slice(0, 8);
  }, [
    expiredOpenLeases.length,
    endingSoonLeases.length,
    occupancyIssues.length,
    isSharedOnlyRole,
    kpiPropertyScope,
    overdue,
    paymentsTracked,
    pendingAgreements.length,
    stats.properties,
    tasks,
  ]);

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
                  <p className="mt-2 text-sm text-primary">
                    <ForwardLinkText>צפייה בנכס</ForwardLinkText>
                  </p>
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
    <div className="workspace-page-stack">
      {isTenantPortalEnabled() ? (
        <p className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
          תצוגה מקדימה:{' '}
          <Link to="/tenant/portal" className="font-medium text-primary hover:underline">
            פורטל שוכר (קריאה בלבד)
          </Link>
        </p>
      ) : null}
      <BrokerDashboardHero
        portfolioLoading={loading}
        portfolioProperties={properties.map((p) => ({ id: p.id, title: p.title }))}
        selectedPropertyId={portfolioPropertyId}
        onSelectProperty={setPortfolioProperty}
        portfolioHeadline={portfolioHeadline}
        portfolioSubline={portfolioSubline}
        workspaceHref={portfolioWorkspaceHref}
        monthlyIncome={formatCurrency(displayedMonthlyIncome)}
        occupancyPercent={portfolioStats.occupancyPercent}
        activeLeases={activeLeaseCount}
        modeLabel={modeLabel}
        incomeHref={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'active' })}
        occupancyHref={globalUnitsFilterHref(kpiPropertyScope ?? null, 'occupied')}
        activeLeasesHref={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'active' })}
        secondaryMetrics={
          properties.length === 0
            ? []
            : [
                {
                  label: 'יחידות תפוסות',
                  value: `${portfolioStats.occupiedUnits}/${portfolioStats.units}`,
                  to: globalUnitsFilterHref(kpiPropertyScope ?? null, 'occupied'),
                },
                {
                  label: 'יחידות פנויות',
                  value: String(vacantUnits),
                  to: globalUnitsFilterHref(kpiPropertyScope ?? null, 'available'),
                },
                {
                  label: 'חוזים שפגו',
                  value: String(expiredOpenLeases.length),
                  to: leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'expired' }),
                },
                {
                  label: 'מסתיימים בתוך 90 יום',
                  value: String(endingSoonLeases.length),
                  to: leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'ending' }),
                },
                ...(paymentsTracked
                  ? [
                      {
                        label: 'תקבולים בפועל',
                        value: formatCurrency(collectedActual),
                        to: paymentsFilterHref(kpiPropertyScope, 'paid'),
                      },
                      {
                        label: 'יתרת חוב (באיחור)',
                        value: formatCurrency(sumPaymentAmounts(overdue)),
                        to: paymentsFilterHref(kpiPropertyScope, 'overdue'),
                      },
                    ]
                  : []),
                {
                  label: 'משימות פתוחות',
                  value: String(openTasks),
                  to: tasksFilterHref({ propertyId: kpiPropertyScope, status: 'not_done' }),
                },
              ]
        }
        onAddManagedProperty={() => openQuickAdd('property')}
        actions={[
          { id: 'property', label: 'נכס', icon: Building2, onClick: () => openQuickAdd('property') },
          { id: 'tenant', label: 'קליטת שוכר', icon: UserPlus, onClick: () => openQuickAdd('tenant'), variant: 'default' },
          { id: 'lease', label: 'חוזה', icon: FileSignature, onClick: () => openQuickAdd('lease') },
          {
            id: 'payment',
            label: 'תשלום',
            icon: Banknote,
            onClick: () => openQuickAdd('payment'),
          },
          { id: 'task', label: 'משימה', icon: Plus, onClick: () => openQuickAdd('task') },
        ]}
      />

      <AttentionStrip
        items={attention.map((item) => ({
          id: item.id,
          title: item.title,
          to: item.to,
          tone: item.id === 'leases' || item.id === 'overdue' ? 'warning' : 'primary',
        }))}
      />

      <div className="dashboard-section flex flex-wrap gap-3 px-3 py-3 text-sm section-flat-mobile">
        <span className="text-muted-foreground">רכיבי דשבורד:</span>
        {(
          [
            ['chart', 'גרף הכנסות'],
            ['tasks', 'משימות'],
            ['signing', 'חתימות'],
            ['properties', 'נכסים'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={widgets[key]}
              onChange={() => {
                const next = { ...widgets, [key]: !widgets[key] };
                widgetsDirty.current = true;
                setWidgets(next);
                writeDashboardWidgets(user?.id, next);
                void saveRemoteDashboardWidgets(next);
              }}
            />
            {label}
          </label>
        ))}
      </div>

      <nav aria-label="מרכזי עבודה" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm">
        <span className="text-muted-foreground">מרכזי עבודה:</span>
        <Link to="/broker/properties" className="font-medium text-primary hover:underline">
          נכסים מנוהלים
        </Link>
        <Link to="/broker/marketing-listings" className="font-medium text-primary hover:underline">
          נכסים לשיווק
        </Link>
        <Link to="/broker/reports" className="font-medium text-primary hover:underline">
          דוחות וניתוחים
        </Link>
      </nav>

      <StatCardGrid>
        <StatCard
          label="נכסים מנוהלים"
          value={portfolioStats.properties}
          subtitle={`${portfolioStats.occupiedUnits}/${portfolioStats.units} יחידות תפוסות`}
          icon={Building2}
          color="#3b82f6"
          loading={loading}
          active={Boolean(portfolioPropertyId)}
          to={
            kpiPropertyScope ? `/broker/properties/${kpiPropertyScope}` : '/broker/properties'
          }
        />
        <StatCard
          label="תפוסה"
          value={`${portfolioStats.occupancyPercent}%`}
          subtitle={`${vacantUnits} פנויות`}
          icon={DoorOpen}
          color="#14b8a6"
          loading={loading}
          to={globalUnitsFilterHref(kpiPropertyScope ?? null, 'available')}
        />
        <StatCard
          label="שוכרים עם חוזה פעיל"
          value={portfolioStats.tenants}
          icon={Users}
          color="#f59e0b"
          loading={loading}
          to={tenantsFilterHref({ propertyId: kpiPropertyScope, filter: 'active' })}
        />
        <StatCard
          label="חוזים פעילים"
          value={activeLeaseCount}
          icon={LayoutList}
          color="#8b5cf6"
          loading={loading}
          to={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'active' })}
        />
        <StatCard
          label="חוזים שפגו"
          value={expiredOpenLeases.length}
          subtitle="פעילים אחרי תאריך הסיום"
          icon={FileWarning}
          color="#ef4444"
          loading={loading}
          to={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'expired' })}
        />
        <StatCard
          label="מסתיימים בקרוב"
          value={endingSoonLeases.length}
          subtitle="בתוך 90 יום"
          icon={LayoutList}
          color="#f59e0b"
          loading={loading}
          to={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'ending' })}
        />
        {paymentsTracked && overdue.length > 0 ? (
          <StatCard
            label="תשלומים באיחור"
            value={overdue.length}
            subtitle={formatCurrency(sumPaymentAmounts(overdue))}
            icon={Banknote}
            color="#ef4444"
            loading={loading}
            to={paymentsFilterHref(kpiPropertyScope, 'overdue')}
          />
        ) : null}
        <StatCard
          label="לידים פעילים"
          value={stats.leads}
          icon={TrendingUp}
          color="#14b8a6"
          loading={loading}
          to={leadsFilterHref('active')}
        />
        <StatCard
          label="משימות פתוחות"
          value={openTasks}
          icon={ClipboardList}
          color="#f59e0b"
          loading={loading}
          to={tasksFilterHref({ propertyId: kpiPropertyScope, status: 'not_done' })}
        />
      </StatCardGrid>

      <div className="grid gap-6 xl:grid-cols-3">
        {widgets.chart ? (
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>הכנסה לפי נכס</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<PageSkeleton cards={1} />}>
              <IncomeByPropertyChart buckets={incomeBuckets} modeLabel={modeLabel} />
            </Suspense>
          </CardContent>
        </Card>
        ) : null}

        <Card className="xl:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>חוזים שפגו או מסתיימים</CardTitle>
            <Link
              to={leasesFilterHref({ propertyId: kpiPropertyScope, filter: 'expired' })}
              className="text-link text-sm hover:underline"
            >
              כל החוזים
            </Link>
          </CardHeader>
          <CardContent>
            {attentionLeases.length === 0 ? (
              <EmptyState
                icon={FileWarning}
                title="אין חוזים שפגו או מסתיימים בתוך 90 יום"
                className="py-6"
              />
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {attentionLeases.map((lease) => (
                  <li key={lease.id}>
                    <Link
                      to={`/broker/leases?open=${lease.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-sm hover:border-primary/40"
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
                    </Link>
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

      <div className="grid gap-6 lg:grid-cols-2">
        {widgets.tasks ? (
        <Card className="elevation-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>משימות קרובות</CardTitle>
            <Link to="/broker/tasks" className="text-link text-sm hover:underline">
              הכל
            </Link>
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
                  <div key={task.id} className="flex items-center gap-3 rounded-xl border border-border/80 p-3">
                    <ClipboardList className="h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{task.title}</p>
                      {task.due_date && (
                        <p className="text-meta">{formatBusinessDate(task.due_date)}</p>
                      )}
                    </div>
                    <Badge
                      style={{
                        backgroundColor: `${TASK_PRIORITY_COLORS[task.priority]}1f`,
                        color: TASK_PRIORITY_COLORS[task.priority],
                      }}
                    >
                      {TASK_PRIORITY_LABELS[task.priority]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        ) : null}

        {widgets.signing ? (
        <Card className="elevation-card">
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
                  <div
                    key={link.id}
                    className="flex items-center justify-between rounded-xl border border-border/80 p-3"
                  >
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
        ) : null}
      </div>

      {widgets.properties ? (
      <PageSection variant="plain">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-section-title">נכסים מנוהלים</h2>
          <Link to="/broker/properties" className="text-link text-sm font-medium hover:underline">
            כל הנכסים
          </Link>
        </div>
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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {(portfolioPropertyId ? scopedProperties : properties).slice(0, 6).map((property) => (
              <ManagedPropertyCard
                key={property.id}
                property={property}
                leases={leases}
                showIncludingVat={showIncludingVat}
                modeLabel={modeLabel}
                formatPropertyIncome={formatPropertyIncome}
              />
            ))}
          </div>
        )}
      </PageSection>
      ) : null}

    </div>
  );
}
