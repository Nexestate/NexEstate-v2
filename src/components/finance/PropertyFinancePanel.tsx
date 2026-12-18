import { AlertCircle, Banknote, CalendarClock, Sparkles, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHARGE_CATEGORY_LABELS,
  CHARGE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  RECEIPT_STATUS_LABELS,
} from '../../lib/finance/ledger';
import { formatFinanceKpiAmount } from '../../lib/finance/displayMoney';
import { FinancePanelError } from './FinancePanelError';
import { chargesToCsv, downloadCsv, receiptsToCsv } from '../../lib/finance/exportLedgerCsv';
import { fetchPropertyLedger, type FinanceCharge, type FinanceReceipt } from '../../lib/services/financeLedgerService';
import { Button } from '../ui/Button';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { DetailSection } from '../ui/DetailPanel';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { PropertyMetersSection } from './PropertyMetersSection';

type Props = { propertyId: string };

const fmt = (d: string) => formatBusinessDate(d);

export function PropertyFinancePanel({ propertyId }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown | null>(null);
  const loadFailed = Boolean(error) && !loading;
  const [debtDue, setDebtDue] = useState(0);
  const [outstanding, setOutstanding] = useState(0);
  const [charges, setCharges] = useState<FinanceCharge[]>([]);
  const [receipts, setReceipts] = useState<FinanceReceipt[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPropertyLedger(propertyId);
      setDebtDue(data.debt_due);
      setOutstanding(data.outstanding);
      setCharges(data.charges);
      setReceipts(data.receipts);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredCharges = useMemo(() => {
    return charges.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (categoryFilter && c.category !== categoryFilter) return false;
      return true;
    });
  }, [charges, statusFilter, categoryFilter]);

  return (
    <div className="space-y-4" data-testid="property-finance-panel">
      {loading && !charges.length && !receipts.length ? (
        <p className="text-meta text-sm">טוען כספי נכס…</p>
      ) : null}
      {error ? <FinancePanelError error={error} onRetry={() => void load()} action="טעינת כספי נכס" /> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 min-w-0">
        <button
          type="button"
          className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start hover:bg-muted/30"
          onClick={() => setStatusFilter('open')}
        >
          <AlertCircle className="h-5 w-5 text-destructive" />
          <div>
            <p className="font-bold tabular-nums">{formatFinanceKpiAmount(debtDue, { loading, loadFailed })}</p>
            <p className="text-meta text-xs">חוב לתשלום (עד היום)</p>
          </div>
        </button>
        <button type="button" className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start" onClick={() => setStatusFilter('')}>
          <CalendarClock className="h-5 w-5 text-warning" />
          <div>
            <p className="font-bold tabular-nums">{formatFinanceKpiAmount(outstanding, { loading, loadFailed })}</p>
            <p className="text-meta text-xs">יתרה כוללת חיובים</p>
          </div>
        </button>
        <button type="button" className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start" onClick={() => { setStatusFilter(''); setCategoryFilter(''); }}>
          <Wallet className="h-5 w-5 text-primary" />
          <div>
            <p className="font-bold">{receipts.length}</p>
            <p className="text-meta text-xs">תקבולים (שוכרי הנכס)</p>
          </div>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`property-charges-${propertyId}.csv`, chargesToCsv(filteredCharges))}>
          ייצוא חיובים CSV
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`property-receipts-${propertyId}.csv`, receiptsToCsv(receipts))}>
          ייצוא תקבולים CSV
        </Button>
        <select className={FINANCE_FIELD_CLASS + ' max-w-40'} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="סינון סטטוס">
          <option value="">כל הסטטוסים</option>
          {(Object.keys(CHARGE_STATUS_LABELS) as (keyof typeof CHARGE_STATUS_LABELS)[]).map((s) => (
            <option key={s} value={s}>
              {CHARGE_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select className={FINANCE_FIELD_CLASS + ' max-w-44'} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="סינון סוג חיוב">
          <option value="">כל סוגי החיוב</option>
          {(Object.keys(CHARGE_CATEGORY_LABELS) as (keyof typeof CHARGE_CATEGORY_LABELS)[]).map((s) => (
            <option key={s} value={s}>
              {CHARGE_CATEGORY_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <DetailSection title={`חיובים (${filteredCharges.length})`}>
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {filteredCharges.map((c) => (
            <li key={c.id} className="flex justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span>
                {fmt(c.due_date)} · {CHARGE_CATEGORY_LABELS[c.category]} · {c.description}
              </span>
              <span className="flex items-center gap-2">
                {formatCurrency(c.amount)}
                <Badge variant="outline">{CHARGE_STATUS_LABELS[c.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title={`תקבולים (${receipts.length})`}>
        <ul className="max-h-56 space-y-2 overflow-y-auto">
          {receipts.map((r) => (
            <li key={r.id} className="flex justify-between gap-2 text-sm">
              <span className="flex items-center gap-1">
                <Banknote className="h-4 w-4" />
                {fmt(r.received_at)} · {PAYMENT_METHOD_LABELS[r.method]}
              </span>
              <span>
                {formatCurrency(r.amount)} <Badge variant="outline">{RECEIPT_STATUS_LABELS[r.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>

      <PropertyMetersSection propertyId={propertyId} />

      <p className="text-meta text-xs">
        <Link to="/broker/settings/finance-automations" className="inline-flex items-center gap-1 text-primary hover:underline">
          <Sparkles className="h-3.5 w-3.5" />
          אוטומציות כספים (העדפות מקומיות)
        </Link>
      </p>
    </div>
  );
}