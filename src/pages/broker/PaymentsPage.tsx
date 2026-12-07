import { AlertCircle, CheckCircle2, CreditCard, Plus, Timer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EntityLinkButton } from '../../components/broker/EntityLinkButton';
import { BackButton } from '../../components/ui/BackButton';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { FilterBar } from '../../components/ui/FilterBar';
import { PageLoader } from '../../components/ui/PageLoader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { fetchAccessiblePropertyIds, fetchPayments } from '../../lib/services';
import { formatCurrency } from '../../lib/utils';
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, type PaymentMethod } from '../../types/domain';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Button } from '../../components/ui/Button';

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'destructive' | 'outline'> = {
  paid: 'success',
  pending: 'outline',
  overdue: 'destructive',
  cancelled: 'warning',
};

export function PaymentsPage() {
  useSetPageHeader('תשלומים', 'כל התשלומים בנכסים המורשים');
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const [searchParams] = useSearchParams();
  const { openPayment, openPaymentById, openTenantById, openUnitById } = useEntityDetail();
  const propertyFilter = searchParams.get('property');
  const tenantFilter = searchParams.get('tenant');
  const openId = searchParams.get('open');
  const [search, setSearch] = useState('');

  const loadPayments = useCallback(async () => {
    if (!user?.id) return [];
    const propertyIds = propertyFilter
      ? [propertyFilter]
      : await fetchAccessiblePropertyIds(user.id, user.role);
    return fetchPayments(propertyIds);
  }, [propertyFilter, user?.id, user?.role]);

  const { data: payments, loading, error, reload } = useAsyncData(loadPayments, [loadPayments]);

  useEntityCreated('payment', reload);

  const scoped = useMemo(() => {
    let list = payments ?? [];
    if (propertyFilter) list = list.filter((p) => p.property_id === propertyFilter);
    if (tenantFilter) list = list.filter((p) => p.tenant_id === tenantFilter);
    return list;
  }, [payments, propertyFilter, tenantFilter]);

  const filtered = useMemo(
    () =>
      scoped.filter(
        (p) =>
          p.tenant_name.includes(search) ||
          p.property_title.includes(search) ||
          p.unit_number.includes(search),
      ),
    [scoped, search],
  );

  const totals = useMemo(() => {
    return {
      pending: scoped.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0),
      overdue: scoped.filter((p) => p.status === 'overdue').reduce((s, p) => s + p.amount, 0),
      paid: scoped.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0),
    };
  }, [scoped]);

  useEffect(() => {
    if (!openId || loading || !payments) return;
    const payment = payments.find((p) => p.id === openId);
    if (payment) openPayment(payment);
    else void openPaymentById(openId);
  }, [openId, loading, payments, openPayment, openPaymentById]);

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      {(propertyFilter || tenantFilter) && (
        <BackButton
          to={propertyFilter ? `/broker/payments?property=${propertyFilter}` : '/broker/payments'}
          label={tenantFilter ? 'חזרה לתשלומי הנכס' : 'חזרה לכל התשלומים'}
        />
      )}
      {propertyFilter && !tenantFilter && (
        <p className="text-sm text-muted-foreground">
          מסונן לפי נכס —{' '}
          <Link to={`/broker/properties/${propertyFilter}`} className="text-primary hover:underline">
            חזרה לעמוד הנכס
          </Link>
          {' · '}
          <Link to="/broker/payments" className="text-primary hover:underline">
            הצג את כל התשלומים
          </Link>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {tenantFilter && scoped[0]?.tenant_name ? (
          <p className="text-meta text-sm font-medium text-foreground">{scoped[0].tenant_name}</p>
        ) : (
          <span />
        )}
        <Button onClick={() => openQuickAdd('payment', propertyFilter ? { propertyId: propertyFilter } : undefined)}>
          <Plus className="h-4 w-4" />
          תשלום חדש
        </Button>
      </div>

      {tenantFilter && (
        <Link
          to={propertyFilter ? `/broker/payments?property=${propertyFilter}` : '/broker/payments'}
          className="text-sm text-primary hover:underline"
        >
          {propertyFilter ? 'כל תשלומי הנכס' : 'הצג את כל התשלומים'}
        </Link>
      )}
      {propertyFilter && !tenantFilter && (
        <Link to="/broker/payments" className="text-sm text-primary hover:underline">
          הצג את כל התשלומים
        </Link>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          שגיאה בטעינת תשלומים. נסה לרענן את הדף.
        </div>
      )}

      <StatCardGrid className="grid-cols-1 sm:grid-cols-3">
        <StatCard
          label="ממתינים לאישור"
          value={formatCurrency(totals.pending)}
          subtitle={`${scoped.filter((p) => p.status === 'pending' || p.status === 'pending_verification').length} רשומות`}
          icon={Timer}
          color="#f59e0b"
        />
        <StatCard
          label="באיחור"
          value={formatCurrency(totals.overdue)}
          subtitle={`${scoped.filter((p) => p.status === 'overdue').length} רשומות`}
          icon={AlertCircle}
          color="#ef4444"
        />
        <StatCard
          label="שולמו (בטווח)"
          value={formatCurrency(totals.paid)}
          subtitle={`${scoped.filter((p) => p.status === 'paid').length} רשומות`}
          icon={CheckCircle2}
          color="#10b981"
        />
      </StatCardGrid>

      <div className="dashboard-section space-y-4">
      <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש שוכר, נכס או יחידה..." />

      {filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="אין תשלומים להצגה"
          description="צור תשלום חדש עבור חוזה פעיל כדי להתחיל מעקב"
          actionLabel="תשלום חדש"
          onAction={() => openQuickAdd('payment', propertyFilter ? { propertyId: propertyFilter } : undefined)}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>שוכר</TableHead>
              <TableHead>נכס</TableHead>
              <TableHead>יחידה</TableHead>
              <TableHead>סכום</TableHead>
              <TableHead>אמצעי תשלום</TableHead>
              <TableHead>תאריך יעד</TableHead>
              <TableHead>סטטוס</TableHead>
              <TableHead>פרטי שוכר</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.id} className="cursor-pointer" onClick={() => openPayment(p)}>
                <TableCell className="font-medium">
                  {p.tenant_id ? (
                    <EntityLinkButton onClick={() => void openTenantById(p.tenant_id!)}>
                      {p.tenant_name}
                    </EntityLinkButton>
                  ) : (
                    p.tenant_name
                  )}
                </TableCell>
                <TableCell>
                  {p.property_id ? (
                    <Link to={`/broker/properties/${p.property_id}`} className="text-primary hover:underline">
                      {p.property_title}
                    </Link>
                  ) : (
                    p.property_title
                  )}
                </TableCell>
                <TableCell>
                  {p.unit_id && p.property_id ? (
                    <EntityLinkButton onClick={() => void openUnitById(p.property_id!, p.unit_id!)}>
                      {p.unit_number}
                    </EntityLinkButton>
                  ) : (
                    p.unit_number
                  )}
                </TableCell>
                <TableCell className="font-medium">{formatCurrency(p.amount)}</TableCell>
                <TableCell className="text-muted-foreground">
                  {p.payment_method ? PAYMENT_METHOD_LABELS[p.payment_method as PaymentMethod] : '—'}
                </TableCell>
                <TableCell>{new Date(p.due_date).toLocaleDateString('he-IL')}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[p.status]}>{PAYMENT_STATUS_LABELS[p.status]}</Badge>
                </TableCell>
                <TableCell>
                  {p.tenant_id ? (
                    <EntityLinkButton onClick={() => void openTenantById(p.tenant_id!)}>פתיחה</EntityLinkButton>
                  ) : (
                    '—'
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      </div>
    </div>
  );
}
