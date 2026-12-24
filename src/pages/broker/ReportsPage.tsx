import { AlertCircle, BarChart3, Building2, Download, ScrollText, Timer, TrendingUp, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { IncomeByPropertyChart } from '../../components/dashboard/IncomeByPropertyChart';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import {
  contractMonthlyIncome,
  incomeByProperty,
  overduePayments,
  pendingPayments,
  sumPaymentAmounts,
} from '../../lib/brokerDashboardInsights';
import { leasesRequiringAttention } from '../../lib/brokerMetrics';
import { downloadCsv } from '../../lib/csvExport';
import {
  fetchBrokerDashboardStats,
  fetchManagedPropertySidebar,
} from '../../lib/services/brokerStatsService';
import { fetchLeases, fetchPayments, fetchTenants } from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import type { Payment } from '../../types/domain';
import type { PropertyWithUnits } from '../../types/domain';
import {
  REPORT_PERIOD_LABELS,
  collectedPaymentsInPeriod,
  parseReportPeriod,
  paymentMatchesPeriod,
  resolveReportPeriodRange,
  type ReportPeriodPreset,
} from '../../lib/reportPeriodFilter';
import {
  appendReportScope,
  globalUnitsFilterHref,
  leasesFilterHref,
  paymentsFilterHref,
  tenantsFilterHref,
} from '../../lib/workspaceFilterParams';
import { formatCurrency, getOccupancyPercent } from '../../lib/utils';
import { FinanceCapabilitiesStrip } from '../../components/finance/FinanceCapabilitiesStrip';
import { PortfolioLedgerSummary } from '../../components/finance/PortfolioLedgerSummary';
import { RevenueForecastPanel } from '../../components/finance/RevenueForecastPanel';
import { RevenueVariancePanel } from '../../components/finance/RevenueVariancePanel';
import { buildMonthlyVariancePoints } from '../../lib/finance/revenueVariance';
import { projectLeaseIncomeForecast } from '../../lib/reports/leaseIncomeForecast';
import { buildPortfolioRentInsights } from '../../lib/reports/rentChangeReport';
import { projectCashflowForecast, projectOccupancyForecast } from '../../lib/reports/occupancyCashflowForecast';
import { propertyProfitabilityRows } from '../../lib/reports/propertyProfitability';
import { fetchOperatingExpenses, sumOperatingExpenses, type OperatingExpensesLoad } from '../../lib/finance/operatingExpensesService';

export function ReportsPage() {
  useSetPageHeader('דוחות וניתוח', undefined, { showRentVat: true });
  const { user } = useAuth();
  const { showIncludingVat, modeLabel } = useRentDisplay();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyFilter = searchParams.get('property') ?? '';
  const { preset: periodPreset, from: periodFrom, to: periodTo } = parseReportPeriod(searchParams);
  const [stats, setStats] = useState({
    monthlyIncome: 0,
    units: 0,
    tenants: 0,
    clients: 0,
    leads: 0,
    tasks: 0,
    occupancyPercent: 0,
  });
  const [properties, setProperties] = useState<
    Array<{ id: string; title: string; occupiedUnits: number; totalUnits: number; monthlyIncome: number }>
  >([]);
  const [leases, setLeases] = useState<Awaited<ReturnType<typeof fetchLeases>>>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [managedProps, setManagedProps] = useState<PropertyWithUnits[]>([]);
  const [expensesLoad, setExpensesLoad] = useState<OperatingExpensesLoad | null>(null);
  const [loading, setLoading] = useState(true);

  const scopedProperties = useMemo(
    () => (propertyFilter ? managedProps.filter((p) => p.id === propertyFilter) : managedProps),
    [managedProps, propertyFilter],
  );

  const scopedLeases = useMemo(
    () => (propertyFilter ? leases.filter((l) => l.property_id === propertyFilter) : leases),
    [leases, propertyFilter],
  );

  const scopedPayments = useMemo(
    () =>
      propertyFilter
        ? payments.filter((p) => p.property_id === propertyFilter)
        : payments,
    [payments, propertyFilter],
  );

  const periodRange = useMemo(
    () => resolveReportPeriodRange(periodPreset, periodFrom, periodTo),
    [periodPreset, periodFrom, periodTo],
  );

  const paymentsInPeriod = useMemo(
    () => scopedPayments.filter((p) => paymentMatchesPeriod(p, periodRange)),
    [scopedPayments, periodRange],
  );

  const collectedInPeriod = useMemo(
    () => collectedPaymentsInPeriod(scopedPayments, periodRange),
    [scopedPayments, periodRange],
  );

  const displayedMonthlyIncome = useMemo(
    () => contractMonthlyIncome(scopedLeases, showIncludingVat),
    [scopedLeases, showIncludingVat],
  );

  const incomeBuckets = useMemo(
    () => incomeByProperty(scopedLeases, scopedProperties, showIncludingVat),
    [scopedLeases, scopedProperties, showIncludingVat],
  );

  const profitability = useMemo(
    () => propertyProfitabilityRows(scopedProperties, scopedLeases, scopedPayments, showIncludingVat),
    [scopedProperties, scopedLeases, scopedPayments, showIncludingVat],
  );

  const occupancyPercent = useMemo(() => {
    const total = scopedProperties.reduce((s, p) => s + (p.totalUnits ?? 0), 0);
    const occupied = scopedProperties.reduce((s, p) => s + (p.occupiedUnits ?? 0), 0);
    return getOccupancyPercent(occupied, total);
  }, [scopedProperties]);

  const expiringSoon = useMemo(() => leasesRequiringAttention(scopedLeases), [scopedLeases]);
  const overdue = useMemo(() => overduePayments(scopedPayments), [scopedPayments]);
  const pending = useMemo(
    () => (periodRange ? pendingPayments(paymentsInPeriod) : pendingPayments(scopedPayments)),
    [scopedPayments, paymentsInPeriod, periodRange],
  );

  const setPropertyFilter = (id: string) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('property', id);
    else next.delete('property');
    setSearchParams(next, { replace: true });
  };

  const drillHref = (href: string) => appendReportScope(href, searchParams);

  const setPeriodPreset = (preset: ReportPeriodPreset) => {
    const next = new URLSearchParams(searchParams);
    if (preset === 'snapshot') next.delete('period');
    else next.set('period', preset);
    if (preset !== 'custom') {
      next.delete('from');
      next.delete('to');
    }
    setSearchParams(next, { replace: true });
  };

  const reportFilters = (
    <div className="flex flex-wrap gap-2">
      <div className="min-w-[12rem]">
        <SearchableSelect
          label="סינון נכס"
          value={propertyFilter || null}
          placeholder="כל הנכסים המנוהלים"
          options={managedProps.map((p) => ({ id: p.id, title: p.title, keywords: [p.title] }))}
          onChange={(id) => setPropertyFilter(id ?? '')}
        />
      </div>
      <select
        className="h-11 min-w-[11rem] rounded-xl border border-border bg-muted/50 px-3 text-sm"
        value={periodPreset}
        onChange={(e) => setPeriodPreset(e.target.value as ReportPeriodPreset)}
        aria-label="סינון תקופה"
      >
        {(Object.keys(REPORT_PERIOD_LABELS) as ReportPeriodPreset[]).map((key) => (
          <option key={key} value={key}>
            {REPORT_PERIOD_LABELS[key]}
          </option>
        ))}
      </select>
      {periodPreset === 'custom' ? (
        <>
          <input
            type="date"
            className="h-11 rounded-xl border border-border bg-muted/50 px-3 text-sm"
            value={periodFrom ?? ''}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              next.set('from', e.target.value);
              setSearchParams(next, { replace: true });
            }}
            aria-label="מתאריך"
          />
          <input
            type="date"
            className="h-11 rounded-xl border border-border bg-muted/50 px-3 text-sm"
            value={periodTo ?? ''}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              next.set('to', e.target.value);
              setSearchParams(next, { replace: true });
            }}
            aria-label="עד תאריך"
          />
        </>
      ) : null}
    </div>
  );

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    Promise.all([
      fetchBrokerDashboardStats(user.id),
      fetchManagedPropertySidebar(user.id),
      fetchLeases(user.id),
      fetchPayments().catch((err) => {
        console.warn('[ReportsPage] payments load failed', err);
        return [] as Awaited<ReturnType<typeof fetchPayments>>;
      }),
    ]).then(([s, { properties: props }, leaseRows, paymentRows]) => {
      setLeases(leaseRows);
      setPayments(paymentRows);
      setManagedProps(props);
      setStats(s);
      setProperties(
        props.map((p) => ({
          id: p.id,
          title: p.title,
          occupiedUnits: p.occupiedUnits,
          totalUnits: p.totalUnits,
          monthlyIncome: p.monthlyIncome,
        })),
      );
      setLoading(false);
      void fetchOperatingExpenses(props.map((p) => p.id))
        .then(setExpensesLoad)
        .catch(() =>
          setExpensesLoad({
            available: false,
            source: 'unavailable',
            rows: [],
            messageHe: 'טעינת הוצאות התפעול נכשלה. לא הוצגו נתוני הדגמה במקומן.',
          }),
        );
    });
  }, [user?.id]);

  const exportUnits = async () => {
    const { properties: props } = await fetchManagedPropertySidebar(user?.id);
    const scoped = propertyFilter ? props.filter((p) => p.id === propertyFilter) : props;
    const rows = scoped.flatMap((p) =>
      p.units.map((u) => [
        p.title,
        u.unit_number,
        u.unit_name ?? '',
        u.unit_status,
        u.area_sqm ?? '',
        u.monthly_rent ?? '',
      ]),
    );
    downloadCsv('units.csv', ['נכס', 'מספר יחידה', 'שם', 'סטטוס', 'שטח', 'דמי שכירות'], rows);
  };

  const exportTenants = async () => {
    const tenants = await fetchTenants(user?.id);
    downloadCsv(
      'tenants.csv',
      ['שם', 'חברה', 'טלפון', 'אימייל', 'נכס', 'סטטוס'],
      tenants.map((t) => [
        t.full_name,
        t.company_name ?? '',
        t.phone ?? '',
        t.email ?? '',
        t.property_title ?? '',
        t.status,
      ]),
    );
  };

  const exportLeases = async () => {
    const leaseRows = await fetchLeases(user?.id);
    const scoped = propertyFilter
      ? leaseRows.filter((l) => l.property_id === propertyFilter)
      : leaseRows;
    downloadCsv(
      'leases.csv',
      ['שוכר', 'נכס', 'יחידה', 'דמי שכירות', 'פיקדון', 'התחלה', 'סיום', 'פעיל'],
      scoped.map((l) => [
        l.tenant_name,
        l.property_title ?? '',
        l.unit_number ?? '',
        l.monthly_rent,
        l.deposit ?? '',
        l.start_date,
        l.end_date,
        l.is_active ? 'כן' : 'לא',
      ]),
    );
  };

  const exportFull = async () => {
    await exportUnits();
    await exportTenants();
    await exportLeases();
  };

  const incomeForecast = useMemo(
    () => projectLeaseIncomeForecast(scopedLeases, { monthsAhead: 6 }),
    [scopedLeases],
  );
  const occupancyForecast = useMemo(
    () => projectOccupancyForecast(scopedLeases, { monthsAhead: 6 }),
    [scopedLeases],
  );
  const cashflowForecast = useMemo(
    () => projectCashflowForecast(scopedLeases, scopedPayments, { monthsAhead: 6 }),
    [scopedLeases, scopedPayments],
  );
  const cashflowForecast3 = useMemo(
    () => projectCashflowForecast(scopedLeases, scopedPayments, { monthsAhead: 3 }),
    [scopedLeases, scopedPayments],
  );
  const cashflowForecast12 = useMemo(
    () => projectCashflowForecast(scopedLeases, scopedPayments, { monthsAhead: 12 }),
    [scopedLeases, scopedPayments],
  );
  const rentInsights = useMemo(
    () =>
      buildPortfolioRentInsights(
        scopedLeases,
        scopedProperties.flatMap((property) => property.units ?? []),
      ),
    [scopedLeases, scopedProperties],
  );

  const variancePoints = useMemo(
    () =>
      buildMonthlyVariancePoints(
        scopedLeases.map((l) => ({
          monthly_rent: l.monthly_rent,
          start_date: l.start_date,
          end_date: l.end_date,
          is_active: l.is_active,
        })),
        scopedPayments.map((p) => ({
          status: p.status,
          amount: p.amount,
          due_date: p.due_date,
          paid_at: p.paid_at,
          payment_date: p.payment_date,
        })),
        periodRange,
      ),
    [scopedLeases, scopedPayments, periodRange],
  );

  return (
    <div className="workspace-page-stack">
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — הדוחות והתחזיות במסך זה מבוססים על נתונים מקומיים ואינם נתוני פרודקשן.
        </p>
      ) : null}
      <FinanceCapabilitiesStrip settingsPath="/broker/settings/finance-automations" />
      <PortfolioLedgerSummary />
      <p className="text-meta text-xs text-muted-foreground">
        סיכום הכרטסת נפרד מתשלומי השכירות ההיסטוריים. אין כפל ספירה בין שני המקורות.
      </p>
      <RevenueVariancePanel points={variancePoints} />
      <RevenueForecastPanel
        leases={scopedLeases.map((l) => ({
          id: l.id,
          monthly_rent: l.monthly_rent,
          start_date: l.start_date,
          end_date: l.end_date,
          is_active: l.is_active,
          property_id: l.property_id,
          tenant_id: l.tenant_id,
          unit_id: l.unit_id,
        }))}
        payments={scopedPayments.map((p) => ({
          status: p.status,
          amount: p.amount,
          due_date: p.due_date,
          paid_at: p.paid_at,
          payment_date: p.payment_date,
          property_id: p.property_id,
          lease_id: p.lease_id,
        }))}
        propertyId={propertyFilter || undefined}
      />
      {!loading && incomeForecast.some((p) => p.projectedIncome > 0) ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">תחזית הכנסה חוזית (6 חודשים)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-muted-foreground">
              חישוב קריאה בלבד מדמי שכירות חוזיים פעילים — ללא שינוי מע״מ היסטורי וללא תחזית AI. זו הכנסה חוזית מאושרת, לא
              תקבול בפועל ולא תחזית מחידוש משוער.
            </p>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {incomeForecast.map((point) => (
                <li
                  key={point.monthKey}
                  className="rounded-xl border border-border/80 bg-card/40 px-3 py-2 text-sm"
                >
                  <p className="font-medium">{point.labelHe}</p>
                  <p className="tabular-nums text-foreground">{formatCurrency(point.projectedIncome)}</p>
                  <p className="text-xs text-muted-foreground">{point.activeLeaseCount} חוזים</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      {!loading ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">שינוי דמי שכירות ומחיר למ״ר</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="text-xs text-muted-foreground">{rentInsights.honestyHe}</p>
            <p>
              שינוי ממוצע:{' '}
              {rentInsights.averagePercentChange == null
                ? 'אין מספיק היסטוריה'
                : `${rentInsights.averagePercentChange.toFixed(1)}%`}
              {rentInsights.weightedPercentChange != null
                ? ` · משוקלל ${rentInsights.weightedPercentChange.toFixed(1)}%`
                : ''}
            </p>
            <p>
              מחיר ממוצע למ״ר לפי שטח רשום:{' '}
              {rentInsights.averagePerSqm == null ? 'אין שטח רשום' : formatCurrency(rentInsights.averagePerSqm)}
            </p>
          </CardContent>
        </Card>
      ) : null}
      {!loading && profitability.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">תקציב מול ביצוע לפי נכס</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-muted-foreground">
              הכנסה חוזית צפויה מול תקבולים בפועל, פער גבייה וחוב פתוח. הוצאות תפעול מוצגות רק כשהטבלה קיימת בשרת.
            </p>
            {expensesLoad ? (
              <p className="mb-3 text-xs text-muted-foreground">{expensesLoad.messageHe}</p>
            ) : null}
            <ul className="space-y-2">
              {profitability.map((row) => {
                const expenses = expensesLoad?.available ? sumOperatingExpenses(expensesLoad.rows, row.id) : null;
                const net = expenses == null ? null : row.collected - expenses;
                return (
                <li key={row.id} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                  <p className="font-medium">{row.title}</p>
                  <p>
                    צפוי {formatCurrency(row.expectedMonthly)} ·{' '}
                    {payments.length === 0
                      ? 'אין תקבולים רשומים — הסכום בפועל אינו ידוע'
                      : `התקבל ${formatCurrency(row.collected)}`}{' '}
                    · גבייה {payments.length === 0 ? 'לא ידוע' : `${row.collectionPercent}%`} · תפוסה {row.occupancyPercent}%
                  </p>
                  {payments.length === 0 ? (
                    <p className="text-muted-foreground">פער גבייה לא מחושב כי אין תקבולים רשומים.</p>
                  ) : (
                    <p className={row.variance < 0 ? 'text-destructive' : 'text-success'}>
                      פער {formatCurrency(row.variance)}
                    </p>
                  )}
                  {expenses != null ? (
                    <p>
                      הוצאות {formatCurrency(expenses)}
                      {payments.length === 0 || net == null
                        ? ' · רווח תפעולי לא ידוע כי חסרים תקבולים רשומים'
                        : ` · רווח תפעולי ${formatCurrency(net)}`}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">הוצאות תפעול חסרות — רווח תפעולי לא מוצג כאפס.</p>
                  )}
                  {row.overdue > 0 ? <p className="text-destructive">באיחור {formatCurrency(row.overdue)}</p> : null}
                </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      {!loading && occupancyForecast.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">תחזית תפוסה (6 חודשים)</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-xs text-muted-foreground">
                לפי תאריכי חוזים פעילים בלבד. אין שינוי אוטומטי של סטטוס יחידות.
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {occupancyForecast.map((point) => (
                  <li key={point.monthKey} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                    <p className="font-medium">{point.labelHe}</p>
                    <p>{point.remainingActive} חוזים פעילים · {point.endingLeases} מסתיימים</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">תחזית תזרים (3 / 6 / 12 חודשים)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                הכנסה חוזית צפויה מול חוב ידוע. זו תחזית, לא תקבול בפועל, וללא חיוב אוטומטי.
              </p>
              {[
                { label: '3 חודשים', points: cashflowForecast3 },
                { label: '6 חודשים', points: cashflowForecast },
                { label: '12 חודשים', points: cashflowForecast12 },
              ].map((group) => (
                <div key={group.label}>
                  <p className="mb-2 text-sm font-medium">{group.label}</p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {group.points.map((point) => (
                      <li key={`${group.label}-${point.monthKey}`} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                        <p className="font-medium">{point.labelHe}</p>
                        <p>צפוי {formatCurrency(point.projectedIn)}</p>
                        {point.knownOverdue > 0 ? (
                          <p className="text-destructive">באיחור {formatCurrency(point.knownOverdue)}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}
      {!propertyFilter ? (
        <GlobalPortfolioBanner moduleLabel="דוחות וניתוחים" globalPath="/broker/reports" />
      ) : (
        <p className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
          מציג דוח לנכס בודד.{' '}
          <button type="button" className="font-medium text-primary underline" onClick={() => setPropertyFilter('')}>
            חזרה לתצוגת כל הנכסים המנוהלים
          </button>
        </p>
      )}
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription={
        propertyFilter
          ? `דוח מסונן לנכס · ${modeLabel}${periodPreset !== 'snapshot' ? ` · ${REPORT_PERIOD_LABELS[periodPreset]}` : ' · מדדי מצב נוכחי'}`
          : `תצוגת פורטפוליו — כל הנכסים המנוהלים (${managedProps.length}) · ${modeLabel}${periodPreset !== 'snapshot' ? ` · ${REPORT_PERIOD_LABELS[periodPreset]}` : ''}`
      }
      loading={loading}
      filters={reportFilters}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => void exportUnits()}>
            <Download className="h-4 w-4" />
            ייצא יחידות
          </Button>
          <Button variant="outline" size="sm" onClick={() => void exportTenants()}>
            <Download className="h-4 w-4" />
            ייצא שוכרים
          </Button>
          <Button variant="outline" size="sm" onClick={() => void exportLeases()}>
            <Download className="h-4 w-4" />
            ייצא חוזים
          </Button>
          <Button size="sm" onClick={() => void exportFull()}>
            <Download className="h-4 w-4" />
            הורד דוח מלא
          </Button>
        </>
      }
      kpis={
      <StatCardGrid className="lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={`הכנסה חוזית (${modeLabel})`}
          value={formatCurrency(displayedMonthlyIncome)}
          subtitle={periodPreset !== 'snapshot' ? 'מצב נוכחי — לא מסונן לפי תקופה' : undefined}
          icon={TrendingUp}
          color="#10b981"
          loading={loading}
          to={drillHref(
            propertyFilter ? leasesFilterHref({ propertyId: propertyFilter, filter: 'active' }) : leasesFilterHref({ filter: 'active' }),
          )}
        />
        {periodRange ? (
          <StatCard
            label="הכנסה שנגבתה בתקופה"
            value={formatCurrency(sumPaymentAmounts(collectedInPeriod))}
            subtitle={`${collectedInPeriod.length} תשלומים`}
            icon={TrendingUp}
            color="#059669"
            loading={loading}
            to={drillHref(paymentsFilterHref(propertyFilter || undefined))}
          />
        ) : null}
        <StatCard
          label="תפוסה"
          value={`${occupancyPercent}%`}
          icon={Building2}
          color="#3b82f6"
          loading={loading}
          to={drillHref(
            propertyFilter
              ? globalUnitsFilterHref(propertyFilter)
              : '/broker/properties',
          )}
        />
        <StatCard
          label="יחידות"
          value={scopedProperties.reduce((s, p) => s + (p.totalUnits ?? 0), 0)}
          icon={BarChart3}
          color="#8b5cf6"
          loading={loading}
          to={drillHref(globalUnitsFilterHref(propertyFilter || undefined))}
        />
        <StatCard
          label="שוכרים עם חוזה פעיל"
          value={stats.tenants}
          icon={Users}
          color="#f59e0b"
          loading={loading}
          to={drillHref(tenantsFilterHref({ propertyId: propertyFilter || undefined, filter: 'active' }))}
        />
        <StatCard
          label="תשלומים באיחור"
          value={scopedPayments.length === 0 ? '—' : formatCurrency(sumPaymentAmounts(overdue))}
          subtitle={scopedPayments.length === 0 ? 'אין רשומות תשלום — הסכום אינו ידוע' : `${overdue.length} פריטים · מצב נוכחי`}
          icon={AlertCircle}
          color="#ef4444"
          loading={loading}
          to={drillHref(paymentsFilterHref(propertyFilter || undefined, 'overdue'))}
        />
        <StatCard
          label="חוזים לטיפול (סיום בטווח 90 יום)"
          value={expiringSoon.length}
          subtitle="מעקב מהיר"
          icon={ScrollText}
          color="#3b82f6"
          loading={loading}
          to={drillHref(leasesFilterHref({ propertyId: propertyFilter || undefined, filter: 'renewal' }))}
        />
      </StatCardGrid>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">הכנסות לפי נכס</CardTitle>
          </CardHeader>
          <CardContent>
            <IncomeByPropertyChart buckets={incomeBuckets} modeLabel={modeLabel} maxBars={8} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">תזרים תשלומים פתוח</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {scopedPayments.length === 0 ? (
              <p className="text-meta rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm">
                אין רשומות תשלום — סכומי חוב/ממתין אינם זמינים.
              </p>
            ) : (
              <>
            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/30 px-4 py-3">
              <span className="flex items-center gap-2 text-sm">
                <Timer className="h-4 w-4 text-warning" />
                ממתינים / לאישור
              </span>
              <span className="font-bold">{formatCurrency(sumPaymentAmounts(pending))}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3">
              <span className="flex items-center gap-2 text-sm">
                <AlertCircle className="h-4 w-4 text-destructive" />
                באיחור
              </span>
              <span className="font-bold text-destructive">{formatCurrency(sumPaymentAmounts(overdue))}</span>
            </div>
            <Link
              to={drillHref(paymentsFilterHref(propertyFilter || undefined))}
              className="text-link inline-flex h-9 w-full items-center justify-center rounded-lg border border-border bg-transparent px-3 text-sm font-medium hover:bg-muted"
            >
              מעבר לניהול תשלומים
            </Link>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">תפוסה לפי נכס</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {properties.filter((p) => !propertyFilter || p.id === propertyFilter).length === 0 ? (
              <p className="text-meta rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm">
                אין נכסים מורשים להצגה בסינון הנוכחי.
              </p>
            ) : null}
            {properties
              .filter((p) => !propertyFilter || p.id === propertyFilter)
              .map((p) => {
              const occ = getOccupancyPercent(p.occupiedUnits, p.totalUnits);
              return (
                <div key={p.id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{p.title}</span>
                    <span className="font-medium text-success">{occ}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-success" style={{ width: `${occ}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">סיכום CRM</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>לידים פעילים</span><span className="font-bold">{stats.leads}</span></div>
            <div className="flex justify-between"><span>לקוחות</span><span className="font-bold">{stats.clients}</span></div>
            <div className="flex justify-between"><span>משימות פתוחות</span><span className="font-bold">{stats.tasks}</span></div>
          </CardContent>
        </Card>
      </div>
    </BrokerWorkspaceShell>
    </div>
  );
}
