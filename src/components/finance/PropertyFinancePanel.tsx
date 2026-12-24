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
import { formatLedgerChargeAmount, ledgerChargeVatCaption } from '../../lib/finance/ledgerDisplay';
import { LEDGER_UNKNOWN_BALANCE_HE, ledgerBalanceKnown } from '../../lib/finance/ledgerBalanceKnown';
import { FinancePanelError } from './FinancePanelError';
import { chargesToCsv, downloadCsv, receiptsToCsv } from '../../lib/finance/exportLedgerCsv';
import {
  fetchFinancialAuditLog,
  fetchPropertyLedger,
  type FinanceCharge,
  type FinanceReceipt,
  type FinancialAuditRow,
} from '../../lib/services/financeLedgerService';
import { Button } from '../ui/Button';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { DetailSection } from '../ui/DetailPanel';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { PropertyMetersSection } from './PropertyMetersSection';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { isFinanceLedgerEnabled } from '../../lib/productCapabilities';

type Props = { propertyId: string };

const fmt = (d: string) => formatBusinessDate(d);

const AUDIT_ACTION_HE: Record<string, string> = {
  insert: 'נוצר',
  update: 'עודכן',
  delete: 'נמחק',
};

export function PropertyFinancePanel({ propertyId }: Props) {
  const { showIncludingVat, modeLabel } = useRentDisplay();
  const writesEnabled = isFinanceLedgerEnabled();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown | null>(null);
  const loadFailed = Boolean(error) && !loading;
  const [debtDue, setDebtDue] = useState(0);
  const [outstanding, setOutstanding] = useState(0);
  const [charges, setCharges] = useState<FinanceCharge[]>([]);
  const [receipts, setReceipts] = useState<FinanceReceipt[]>([]);
  const [unitLabels, setUnitLabels] = useState<Record<string, string>>({});
  const [tenantLabels, setTenantLabels] = useState<Record<string, string>>({});
  const [currentTenantIds, setCurrentTenantIds] = useState<string[]>([]);
  const [audit, setAudit] = useState<FinancialAuditRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [occupancyFilter, setOccupancyFilter] = useState<'all' | 'current' | 'previous'>('all');
  const ledgerKnown = ledgerBalanceKnown({ chargeCount: charges.length, receiptCount: receipts.length });
  const balanceUnknown = !loading && !loadFailed && !ledgerKnown;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPropertyLedger(propertyId);
      setDebtDue(data.debt_due);
      setOutstanding(data.outstanding);
      setCharges(data.charges);
      setReceipts(data.receipts);
      setUnitLabels(data.unitLabels);
      setTenantLabels(data.tenantLabels);
      setCurrentTenantIds(data.currentTenantIds);
      const entityIds = [...data.charges.map((c) => c.id), ...data.receipts.map((r) => r.id)];
      setAudit(await fetchFinancialAuditLog(entityIds).catch(() => []));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const currentSet = useMemo(() => new Set(currentTenantIds), [currentTenantIds]);

  const matchesOccupancy = (tenantId: string | null) => {
    if (occupancyFilter === 'all' || !tenantId) return occupancyFilter === 'all' || occupancyFilter === 'previous';
    const current = currentSet.has(tenantId);
    return occupancyFilter === 'current' ? current : !current;
  };

  const filteredCharges = useMemo(() => {
    return charges.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (categoryFilter && c.category !== categoryFilter) return false;
      if (unitFilter && c.unit_id !== unitFilter) return false;
      if (!matchesOccupancy(c.tenant_id)) return false;
      return true;
    });
  }, [charges, statusFilter, categoryFilter, unitFilter, occupancyFilter, currentSet]);

  const filteredReceipts = useMemo(() => {
    return receipts.filter((r) => matchesOccupancy(r.tenant_id));
  }, [receipts, occupancyFilter, currentSet]);

  const unitOptions = useMemo(() => {
    const ids = new Set(charges.map((c) => c.unit_id).filter(Boolean) as string[]);
    for (const id of Object.keys(unitLabels)) ids.add(id);
    return [...ids];
  }, [charges, unitLabels]);

  return (
    <div className="space-y-4" data-testid="property-finance-panel">
      {loading && !charges.length && !receipts.length ? (
        <p className="text-meta text-sm">טוען כספי נכס…</p>
      ) : null}
      {error ? <FinancePanelError error={error} onRetry={() => void load()} action="טעינת כספי נכס" /> : null}
      {!writesEnabled ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          כרטסת הנכס מוצגת לקריאה בלבד. כתיבת חיובים ותקבולים כבויה עד אישור נפרד. תצוגת סכומים: {modeLabel}.
        </p>
      ) : null}
      {balanceUnknown ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          {LEDGER_UNKNOWN_BALANCE_HE}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 min-w-0">
        <button
          type="button"
          className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start hover:bg-muted/30"
          onClick={() => setStatusFilter('open')}
        >
          <AlertCircle className="h-5 w-5 text-destructive" />
          <div>
            <p className="font-bold tabular-nums">{formatFinanceKpiAmount(debtDue, { loading, loadFailed, unknown: balanceUnknown })}</p>
            <p className="text-meta text-xs">חוב לתשלום (עד היום)</p>
          </div>
        </button>
        <button type="button" className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start" onClick={() => setStatusFilter('')}>
          <CalendarClock className="h-5 w-5 text-warning" />
          <div>
            <p className="font-bold tabular-nums">{formatFinanceKpiAmount(outstanding, { loading, loadFailed, unknown: balanceUnknown })}</p>
            <p className="text-meta text-xs">יתרה כוללת חיובים</p>
          </div>
        </button>
        <button type="button" className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/60 p-3 text-start" onClick={() => { setStatusFilter(''); setCategoryFilter(''); }}>
          <Wallet className="h-5 w-5 text-primary" />
          <div>
            <p className="font-bold">{balanceUnknown ? '—' : receipts.length}</p>
            <p className="text-meta text-xs">תקבולים (שוכרי הנכס)</p>
          </div>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`property-charges-${propertyId}.csv`, chargesToCsv(filteredCharges))}>
          ייצוא חיובים CSV
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`property-receipts-${propertyId}.csv`, receiptsToCsv(filteredReceipts))}>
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
        <select className={FINANCE_FIELD_CLASS + ' max-w-40'} value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} aria-label="סינון יחידה">
          <option value="">כל היחידות</option>
          {unitOptions.map((id) => (
            <option key={id} value={id}>
              {unitLabels[id] ?? 'יחידה'}
            </option>
          ))}
        </select>
        <select
          className={FINANCE_FIELD_CLASS + ' max-w-44'}
          value={occupancyFilter}
          onChange={(e) => setOccupancyFilter(e.target.value as 'all' | 'current' | 'previous')}
          aria-label="שוכר נוכחי או קודם"
        >
          <option value="all">כל השוכרים</option>
          <option value="current">שוכרים נוכחיים</option>
          <option value="previous">שוכרים קודמים</option>
        </select>
      </div>

      <DetailSection title={`חיובים (${filteredCharges.length})`}>
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {filteredCharges.map((c) => (
            <li key={c.id} className="flex justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span>
                {fmt(c.due_date)}
                {c.period_start ? ` · תקופה ${fmt(c.period_start)}` : ''}
                {' · '}
                {CHARGE_CATEGORY_LABELS[c.category]} · {c.description}
                {c.unit_id ? ` · ${unitLabels[c.unit_id] ?? 'יחידה'}` : ''}
                {c.tenant_id ? ` · ${tenantLabels[c.tenant_id] ?? 'שוכר'}` : ''}
              </span>
              <span className="flex items-center gap-2">
                {formatLedgerChargeAmount(c, showIncludingVat)}
                {ledgerChargeVatCaption(c, showIncludingVat) ? (
                  <span className="text-meta text-xs">{ledgerChargeVatCaption(c, showIncludingVat)}</span>
                ) : null}
                <Badge variant="outline">{CHARGE_STATUS_LABELS[c.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title={`תקבולים (${filteredReceipts.length})`}>
        <ul className="max-h-56 space-y-2 overflow-y-auto">
          {filteredReceipts.map((r) => (
            <li key={r.id} className="flex justify-between gap-2 text-sm">
              <span className="flex items-center gap-1">
                <Banknote className="h-4 w-4" />
                {fmt(r.received_at)} · {PAYMENT_METHOD_LABELS[r.method]}
                {r.tenant_id ? ` · ${tenantLabels[r.tenant_id] ?? 'שוכר'}` : ''}
              </span>
              <span>
                {formatCurrency(r.amount)} <Badge variant="outline">{RECEIPT_STATUS_LABELS[r.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title={`תיעוד פעולות (${audit.length})`}>
        {audit.length === 0 ? (
          <p className="text-meta text-sm">אין פעולות כרטסת מתועדות לנכס זה.</p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {audit.map((row) => (
              <li key={row.id}>
                {fmt(row.created_at)} · {AUDIT_ACTION_HE[row.action] ?? row.action} · {row.entity_type === 'billing_charges' ? 'חיוב' : row.entity_type === 'payment_receipts' ? 'תקבול' : 'רשומה כספית'}
              </li>
            ))}
          </ul>
        )}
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
