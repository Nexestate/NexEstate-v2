import { AlertCircle, BarChart3, Building2, Download, ScrollText, Timer, TrendingUp, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IncomeByPropertyChart } from '../../components/dashboard/IncomeByPropertyChart';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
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
  fetchLeases,
  fetchManagedPropertySidebar,
  fetchPayments,
  fetchTenants,
} from '../../lib/services';
import type { Payment } from '../../types/domain';
import type { PropertyWithUnits } from '../../types/domain';
import { formatCurrency, getOccupancyPercent } from '../../lib/utils';

export function ReportsPage() {
  useSetPageHeader('דוחות וניתוח', 'סקירה פיננסית ותפעולית');
  const { user } = useAuth();
  const { showIncludingVat, modeLabel } = useRentDisplay();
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
  const [loading, setLoading] = useState(true);

  const displayedMonthlyIncome = useMemo(
    () => contractMonthlyIncome(leases, showIncludingVat),
    [leases, showIncludingVat],
  );

  const incomeBuckets = useMemo(
    () => incomeByProperty(leases, managedProps, showIncludingVat),
    [leases, managedProps, showIncludingVat],
  );

  const expiringSoon = useMemo(() => leasesRequiringAttention(leases), [leases]);
  const overdue = useMemo(() => overduePayments(payments), [payments]);
  const pending = useMemo(() => pendingPayments(payments), [payments]);

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    Promise.all([
      fetchBrokerDashboardStats(user.id),
      fetchManagedPropertySidebar(user.id),
      fetchLeases(user.id),
      fetchPayments(),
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
    });
  }, [user?.id]);

  const exportUnits = async () => {
    const { properties: props } = await fetchManagedPropertySidebar(user?.id);
    const rows = props.flatMap((p) =>
      p.units.map((u) => [
        p.title,
        u.unit_number,
        u.unit_name ?? '',
        u.unit_status,
        u.area_sqm ?? '',
        u.monthly_rent ?? '',
      ]),
    );
    downloadCsv('units.csv', ['נכס', 'מספר יחידה', 'שם', 'סטטוס', 'שטח', 'שכ"ד'], rows);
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
    const leases = await fetchLeases(user?.id);
    downloadCsv(
      'leases.csv',
      ['שוכר', 'נכס', 'יחידה', 'שכ"ד', 'פיקדון', 'התחלה', 'סיום', 'פעיל'],
      leases.map((l) => [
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

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="דוחות וניתוח" description="סקירה פיננסית, תשלומים וחוזים — נתונים חיים מהמערכת" />

      <div className="flex flex-wrap gap-2">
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
      </div>

      <StatCardGrid className="lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={`הכנסה חוזית (${modeLabel})`}
          value={formatCurrency(displayedMonthlyIncome)}
          icon={TrendingUp}
          color="#10b981"
          to="/broker"
        />
        <StatCard label="תפוסה" value={`${stats.occupancyPercent}%`} icon={Building2} color="#3b82f6" to="/broker/properties" />
        <StatCard label="יחידות" value={stats.units} icon={BarChart3} color="#8b5cf6" to="/broker/units" />
        <StatCard
          label="שוכרים עם חוזה פעיל"
          value={stats.tenants}
          icon={Users}
          color="#f59e0b"
          to="/broker/tenants"
        />
        <StatCard
          label="תשלומים באיחור"
          value={formatCurrency(sumPaymentAmounts(overdue))}
          subtitle={`${overdue.length} פריטים`}
          icon={AlertCircle}
          color="#ef4444"
          to="/broker/payments"
        />
        <StatCard
          label="חוזים לטיפול (±90 יום)"
          value={expiringSoon.length}
          subtitle="מעקב מהיר"
          icon={ScrollText}
          color="#3b82f6"
          to="/broker/tenants?tab=leases"
        />
      </StatCardGrid>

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
            {payments.length === 0 ? (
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
              to="/broker/payments"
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
            {properties.map((p) => {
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
    </div>
  );
}
