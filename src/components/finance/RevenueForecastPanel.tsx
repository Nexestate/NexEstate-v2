import { useMemo, useState } from 'react';
import { projectRevenueHorizon, sumCollected, sumExpected, type ForecastHorizon } from '../../lib/finance/revenueForecast';
import { formatCurrency } from '../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';

type LeaseRow = {
  monthly_rent: number;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  property_id?: string;
  tenant_id?: string | null;
  unit_id?: string | null;
};

type PaymentRow = {
  status: string;
  amount: number;
  due_date: string;
  paid_at?: string | null;
  payment_date?: string | null;
  property_id?: string | null;
  lease_id?: string | null;
};

export function RevenueForecastPanel({
  leases,
  payments,
  propertyId,
  tenantId,
}: {
  leases: LeaseRow[];
  payments: PaymentRow[];
  propertyId?: string;
  tenantId?: string;
}) {
  const [horizon, setHorizon] = useState<ForecastHorizon>(6);

  const scopedLeases = useMemo(() => {
    let rows = leases;
    if (propertyId) rows = rows.filter((l) => l.property_id === propertyId);
    if (tenantId) rows = rows.filter((l) => l.tenant_id === tenantId);
    return rows;
  }, [leases, propertyId, tenantId]);

  const scopedPayments = useMemo(() => {
    if (!propertyId && !tenantId) return payments;
    const leaseIds = new Set(scopedLeases.map((l) => (l as { id?: string }).id).filter(Boolean));
    return payments.filter(
      (p) =>
        (propertyId && p.property_id === propertyId) ||
        (tenantId && p.lease_id && leaseIds.has(p.lease_id)),
    );
  }, [payments, propertyId, scopedLeases, tenantId]);

  const points = useMemo(
    () => projectRevenueHorizon(scopedLeases, scopedPayments, horizon),
    [scopedLeases, scopedPayments, horizon],
  );

  const expected = sumExpected(points);
  const collected = sumCollected(points);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-section-title">תחזית הכנסות (חוזית)</CardTitle>
        <div className="flex gap-1 rounded-lg border border-border p-1 text-xs">
          {([3, 6, 12] as ForecastHorizon[]).map((h) => (
            <button
              key={h}
              type="button"
              className={horizon === h ? 'rounded-md bg-primary px-2 py-1 text-primary-foreground' : 'px-2 py-1'}
              onClick={() => setHorizon(h)}
            >
              {h} ח׳
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">צפוי ({horizon} חודשים)</p>
          <p className="text-lg font-bold">{formatCurrency(expected)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">התקבל (חודשים שעברו)</p>
          <p className="text-lg font-bold">{formatCurrency(collected)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">הערה</p>
          <p className="text-sm text-muted-foreground">
            צפוי מחוזים פעילים; לא כולל נספחים שלא אושרו; אפס בפועל ≠ ידוע.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}