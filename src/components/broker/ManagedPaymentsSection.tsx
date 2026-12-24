import { AlertCircle, CheckCircle2, CreditCard, Plus, Timer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { filterPaymentsByFocus } from '../../lib/listFilterEngine';
import { parsePaymentFocus, type PaymentFocusFilter } from '../../lib/workspaceFilterParams';
import { BrokerWorkspaceShell } from './BrokerWorkspaceShell';
import { EntityLinkButton } from './EntityLinkButton';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { fetchAccessiblePropertyIds, fetchPayments } from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, type PaymentMethod } from '../../types/domain';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { BackButton } from '../ui/BackButton';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { KpiActiveFilterBar } from '../dashboard/KpiActiveFilterBar';

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'destructive' | 'outline'> = {
  paid: 'success',
  pending: 'outline',
  overdue: 'destructive',
  cancelled: 'warning',
};

export interface ManagedPaymentsSectionProps {
  /** Property workspace scope — fixes data to one property. */
  propertyId?: string;
}

export function ManagedPaymentsSection({ propertyId: scopedPropertyId }: ManagedPaymentsSectionProps) {
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const [searchParams, setSearchParams] = useSearchParams();
  const { openPayment, openPaymentById, openTenantById, openUnitById } = useEntityDetail();
  const propertyFilter = scopedPropertyId ?? searchParams.get('property');
  const tenantFilter = searchParams.get('tenant');
  const openId = searchParams.get('open');
  const [search, setSearch] = useState('');
  const [focus, setFocus] = useState<PaymentFocusFilter | 'all'>(() =>
    parsePaymentFocus(searchParams.get('focus')),
  );

  useEffect(() => {
    setFocus(parsePaymentFocus(searchParams.get('focus')));
  }, [searchParams]);

  const applyFocus = (next: PaymentFocusFilter | 'all') => {
    applyKpiFilter(() => {
      setFocus(next);
      const params = new URLSearchParams(searchParams);
      if (next === 'all') params.delete('focus');
      else params.set('focus', next);
      setSearchParams(params, { replace: true });
    });
  };

  const focusLabel =
    focus === 'pending' ? 'תשלומים ממתינים' : focus === 'overdue' ? 'תשלומים באיחור' : focus === 'paid' ? 'תשלומים ששולמו' : null;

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

  const filtered = useMemo(() => {
    let list = filterPaymentsByFocus(scoped, focus);
    return list.filter(
      (p) =>
        p.tenant_name.includes(search) ||
        p.property_title.includes(search) ||
        p.unit_number.includes(search),
    );
  }, [scoped, search, focus]);

  const totals = useMemo(
    () => ({
      pending: scoped.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0),
      overdue: scoped.filter((p) => p.status === 'overdue').reduce((s, p) => s + p.amount, 0),
      paid: scoped.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0),
    }),
    [scoped],
  );

  useEffect(() => {
    if (!openId || loading || !payments) return;
    const payment = payments.find((p) => p.id === openId);
    if (payment) openPayment(payment);
    else void openPaymentById(openId);
  }, [openId, loading, payments, openPayment, openPaymentById]);

  const scope: 'global' | 'property' = scopedPropertyId || propertyFilter ? 'property' : 'global';

  return (
    <>
      {!scopedPropertyId && (propertyFilter || tenantFilter) && !tenantFilter ? (
        <BackButton to="/broker/payments" label="חזרה לכל התשלומים" className="mb-2" />
      ) : null}
      {!scopedPropertyId && tenantFilter ? (
        <BackButton
          to={propertyFilter ? `/broker/payments?property=${propertyFilter}` : '/broker/payments'}
          label="חזרה לתשלומי הנכס"
          className="mb-2"
        />
      ) : null}

      <BrokerWorkspaceShell
        scope={scope}
        scopeDescription={
          scopedPropertyId
            ? 'תשלומים בנכס זה בלבד'
            : tenantFilter && scoped[0]?.tenant_name
              ? `תשלומים עבור ${scoped[0].tenant_name}`
              : undefined
        }
        scopeLinks={
          propertyFilter && !scopedPropertyId && !tenantFilter
            ? {
                propertyId: propertyFilter,
                allItemsHref: '/broker/payments',
                allItemsLabel: 'כל התשלומים',
              }
            : undefined
        }
        actions={
          <Button onClick={() => openQuickAdd('payment', propertyFilter ? { propertyId: propertyFilter } : undefined)}>
            <Plus className="h-4 w-4" />
            תשלום חדש
          </Button>
        }
        kpis={
          <StatCardGrid className="grid-cols-1 sm:grid-cols-3">
            <StatCard
              label="ממתינים לאישור"
              value={formatCurrency(totals.pending)}
              subtitle={`${scoped.filter((p) => p.status === 'pending' || p.status === 'pending_verification').length} רשומות`}
              icon={Timer}
              color="#f59e0b"
              loading={loading}
              active={focus === 'pending'}
              onClick={() => toggleKpiFilter(focus, 'pending', 'all', applyFocus)}
            />
            <StatCard
              label="באיחור"
              value={formatCurrency(totals.overdue)}
              subtitle={`${scoped.filter((p) => p.status === 'overdue').length} רשומות`}
              icon={AlertCircle}
              color="#ef4444"
              loading={loading}
              active={focus === 'overdue'}
              onClick={() => toggleKpiFilter(focus, 'overdue', 'all', applyFocus)}
            />
            <StatCard
              label="שולמו (בטווח)"
              value={formatCurrency(totals.paid)}
              subtitle={`${scoped.filter((p) => p.status === 'paid').length} רשומות`}
              icon={CheckCircle2}
              color="#10b981"
              loading={loading}
              active={focus === 'paid'}
              onClick={() => toggleKpiFilter(focus, 'paid', 'all', applyFocus)}
            />
          </StatCardGrid>
        }
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="חיפוש שוכר, נכס או יחידה..."
        loading={loading}
        error={error ? 'שגיאה בטעינת תשלומים. נסה לרענן את הדף.' : null}
        onRetry={reload}
        empty={
          filtered.length === 0
            ? {
                icon: CreditCard,
                title: 'אין תשלומים להצגה',
                description: isDemoMode()
                  ? 'צור תשלום חדש עבור חוזה פעיל כדי להתחיל מעקב'
                  : 'אין רשומות תשלום בשרת. אין הסקת תשלום מחוזה ואין יצירת חיוב אוטומטי.',
                actionLabel: 'תשלום חדש',
                onAction: () =>
                  openQuickAdd('payment', propertyFilter ? { propertyId: propertyFilter } : undefined),
              }
            : null
        }
      >
        {focusLabel ? (
          <KpiActiveFilterBar label={focusLabel} onClear={() => applyFocus('all')} className="mb-2" />
        ) : null}
        {filtered.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>שוכר</TableHead>
                {!propertyFilter && <TableHead>נכס</TableHead>}
                <TableHead>יחידה</TableHead>
                <TableHead>סכום</TableHead>
                <TableHead>אמצעי תשלום</TableHead>
                <TableHead>תאריך יעד</TableHead>
                <TableHead>סטטוס</TableHead>
                <TableHead className="w-24" />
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
                  {!propertyFilter && (
                    <TableCell>
                      {p.property_id ? (
                        <Link to={`/broker/properties/${p.property_id}`} className="text-primary hover:underline">
                          {p.property_title}
                        </Link>
                      ) : (
                        p.property_title
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    {p.unit_id && p.property_id ? (
                      <EntityLinkButton onClick={() => void openUnitById(p.property_id!, p.unit_id!)}>
                        {p.unit_number}
                      </EntityLinkButton>
                    ) : (
                      p.unit_number
                    )}
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">{formatCurrency(p.amount)}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {p.payment_method ? PAYMENT_METHOD_LABELS[p.payment_method as PaymentMethod] : '—'}
                  </TableCell>
                  <TableCell className="text-sm">{formatBusinessDate(p.due_date)}</TableCell>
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
        ) : null}
      </BrokerWorkspaceShell>
    </>
  );
}