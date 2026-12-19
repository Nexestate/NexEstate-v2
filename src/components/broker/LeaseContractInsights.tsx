import { Link } from 'react-router-dom';
import { buildLeaseContractSnapshot } from '../../lib/leaseContractSnapshot';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import type { Lease } from '../../types/domain';

export function LeaseContractInsights({
  leases,
  areaSqm,
  annexLeaseId,
}: {
  leases: Lease[];
  areaSqm?: number | null;
  annexLeaseId?: string | null;
}) {
  if (leases.length === 0) return null;
  const snapshot = buildLeaseContractSnapshot(leases, { areaSqm });
  const targetLeaseId = annexLeaseId ?? leases.find((lease) => lease.is_active)?.id ?? leases[0]?.id;

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/10 p-3 text-sm">
      <p className="font-medium">הכנסה חוזית והיסטוריית מחיר</p>
      <p className="text-xs text-muted-foreground">{snapshot.honestyHe}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">שכירות נוכחית בחוזה</dt>
          <dd>{snapshot.currentRent != null ? formatCurrency(snapshot.currentRent) : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">מחיר למ״ר לפי שטח רשום</dt>
          <dd>{snapshot.perSqm != null ? formatCurrency(snapshot.perSqm) : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">הכנסה חוזית ל-6 חודשים</dt>
          <dd>{formatCurrency(snapshot.nextSixMonthsContractIncome)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">יתרת תקופה משוערת</dt>
          <dd>
            {snapshot.remainingMonths} חודשים
            {snapshot.remainingContractIncome != null
              ? ` · ${formatCurrency(snapshot.remainingContractIncome)}`
              : ''}
          </dd>
        </div>
      </dl>
      {snapshot.history.length > 0 ? (
        <ul className="space-y-1">
          {snapshot.history.map((row) => (
            <li key={row.leaseId} className="flex flex-wrap justify-between gap-2 text-xs">
              <span>
                {formatBusinessDate(row.startDate)} – {formatBusinessDate(row.endDate)}
              </span>
              <span>
                {formatCurrency(row.monthlyRent)}
                {row.changeVsPreviousPercent != null
                  ? ` · ${row.changeVsPreviousPercent > 0 ? '+' : ''}${row.changeVsPreviousPercent.toFixed(1)}% מהקודם`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {targetLeaseId ? (
        <div className="flex flex-wrap gap-2">
          <Link
            className="text-primary underline"
            to={`/broker/lease-import?annexFor=${encodeURIComponent(targetLeaseId)}`}
          >
            העלאת נספח לחוזה
          </Link>
          <Link className="text-primary underline" to="/broker/lease-drafts">
            הכנת טיוטת נספח
          </Link>
        </div>
      ) : null}
    </div>
  );
}
