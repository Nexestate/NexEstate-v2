import { AlertCircle, Banknote, CalendarClock, PiggyBank, Plus, Receipt, Wallet } from 'lucide-react';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { applyKpiFilter } from '../../lib/kpiDrillDown';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { chargesToCsv, downloadCsv, receiptsToCsv, tenantLedgerToCsv } from '../../lib/finance/exportLedgerCsv';
import {
  CHARGE_CATEGORY_LABELS,
  CHARGE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  RECEIPT_STATUS_LABELS,
  RECEIPT_TYPE_LABELS,
  suggestFifoAllocations,
  type FinanceCheckStatus,
} from '../../lib/finance/ledger';
import {
  allocateReceipt,
  createCheck,
  fetchFinancialAuditLog,
  fetchTenantLedger,
  generateRentCharges,
  updateLeaseRentAmountBasis,
  recordReceipt,
  updateCheckStatus,
  voidCharge,
  voidReceipt,
  type FinanceCharge,
  type FinanceCheck,
  type FinanceReceipt,
  type FinanceTenantBalance,
  type FinancialAuditRow,
} from '../../lib/services/financeLedgerService';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import type { Lease } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { MoneyInput } from '../ui/MoneyInput';
import { Button } from '../ui/Button';
import { SearchableSelect } from '../ui/SearchableSelect';
import { DetailSection } from '../ui/DetailPanel';
import { AddChargeModal } from './AddChargeModal';
import { RecordReceiptModal } from './RecordReceiptModal';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { TenantFinanceInstrumentsSection } from './TenantFinanceInstrumentsSection';
import { FinancePanelError } from './FinancePanelError';
import { FinancePartialLoadBanner } from './FinancePartialLoadBanner';
import { FinanceDateRangeFilters } from './FinanceFilterFields';
import { formatFinanceKpiAmount } from '../../lib/finance/displayMoney';
import { formatLedgerChargeAmount, ledgerChargeVatCaption } from '../../lib/finance/ledgerDisplay';
import { LEDGER_UNKNOWN_BALANCE_HE, ledgerBalanceKnown } from '../../lib/finance/ledgerBalanceKnown';
import type { FinanceLedgerPart } from '../../lib/services/financeLedgerService';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { isFinanceLedgerEnabled } from '../../lib/productCapabilities';

type Props = {
  tenantId: string;
  managerId?: string;
  leases: Lease[];
};

const CHECK_STATUS_LABELS: Record<FinanceCheckStatus, string> = {
  received: 'התקבל',
  deposited: 'הופקד',
  cleared: 'נפרע',
  bounced: 'חזר',
  cancelled: 'בוטל',
};

const fmtDate = (d: string) => formatBusinessDate(d);

export function TenantFinancePanel({ tenantId, managerId, leases }: Props) {
  const writesEnabled = isFinanceLedgerEnabled();
  const { showIncludingVat, modeLabel } = useRentDisplay();
  const [financeFocus, setFinanceFocus] = useState<'all' | 'debt' | 'upcoming' | 'credit' | 'deposits'>('all');
  const [charges, setCharges] = useState<FinanceCharge[]>([]);
  const [receipts, setReceipts] = useState<FinanceReceipt[]>([]);
  const [checks, setChecks] = useState<FinanceCheck[]>([]);
  const [balance, setBalance] = useState<FinanceTenantBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown | null>(null);
  const [partialErrors, setPartialErrors] = useState<FinanceLedgerPart[]>([]);
  const balanceLoadFailed =
    partialErrors.includes('balance') || (Boolean(error) && !loading && !charges.length && !receipts.length);
  const ledgerKnown = ledgerBalanceKnown({ chargeCount: charges.length, receiptCount: receipts.length });
  const balanceUnknown = !loading && !balanceLoadFailed && !ledgerKnown;
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaseId, setLeaseId] = useState(leases[0]?.id ?? '');
  const year = new Date().getFullYear();
  const [genFrom, setGenFrom] = useState(`${year}-01-01`);
  const [genTo, setGenTo] = useState(`${year}-12-31`);
  const [rentBasis, setRentBasis] = useState<'net' | 'gross' | 'unknown'>('unknown');
  const [checkNumber, setCheckNumber] = useState('');
  const [checkAmount, setCheckAmount] = useState('');
  const [checkDue, setCheckDue] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [propertyFilter, setPropertyFilter] = useState('');
  const [leaseFilter, setLeaseFilter] = useState('');
  const [audit, setAudit] = useState<FinancialAuditRow[]>([]);

  const lease = leases.find((l) => l.id === leaseId) ?? leases[0];

  const propertyOptions = useMemo(() => {
    const ids = new Map<string, string>();
    for (const l of leases) {
      if (l.property_id) ids.set(l.property_id, l.property_title ?? l.property_id);
    }
    return [...ids.entries()];
  }, [leases]);

  const filteredCharges = useMemo(() => {
    return charges.filter((c) => {
      if (filterFrom && c.due_date < filterFrom) return false;
      if (filterTo && c.due_date > filterTo) return false;
      if (categoryFilter && c.category !== categoryFilter) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      if (propertyFilter && c.property_id !== propertyFilter) return false;
      if (leaseFilter && c.lease_id !== leaseFilter) return false;
      const today = new Date().toISOString().slice(0, 10);
      if (financeFocus === 'debt' && !(c.remaining_amount > 0 && c.due_date <= today)) return false;
      if (financeFocus === 'upcoming' && !(c.remaining_amount > 0 && c.due_date > today)) return false;
      return true;
    });
  }, [charges, filterFrom, filterTo, categoryFilter, statusFilter, propertyFilter, leaseFilter, financeFocus]);

  const filteredReceipts = useMemo(() => {
    return receipts.filter((r) => {
      const d = r.received_at.slice(0, 10);
      if (filterFrom && d < filterFrom) return false;
      if (filterTo && d > filterTo) return false;
      if (leaseFilter && r.lease_id !== leaseFilter) return false;
      if (financeFocus === 'credit' && !(r.status !== 'void' && r.unallocated_amount > 0)) return false;
      if (financeFocus === 'deposits' && r.receipt_type !== 'security_deposit') return false;
      return true;
    });
  }, [receipts, filterFrom, filterTo, leaseFilter, financeFocus]);

  useEffect(() => {
    const b = (lease as { monthly_rent_amount_basis?: string } | undefined)?.monthly_rent_amount_basis;
    if (b === 'net' || b === 'gross' || b === 'unknown') setRentBasis(b);
  }, [lease?.id, lease]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTenantLedger(tenantId);
      setCharges(data.charges);
      setReceipts(data.receipts);
      setChecks(data.checks);
      setBalance(data.balance);
      setPartialErrors(data.errors.map((e) => e.part));
      setError(null);
      const entityIds = [...data.charges.map((c) => c.id), ...data.receipts.map((r) => r.id)];
      setAudit(await fetchFinancialAuditLog(entityIds).catch(() => []));
    } catch (e) {
      setPartialErrors([]);
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCharges = useMemo(() => charges.filter((c) => c.remaining_amount > 0 && c.status !== 'draft'), [charges]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const msg = await fn();
      if (msg) setNotice(msg);
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const generate = () =>
    run(async () => {
      if (!lease) return;
      if (lease.include_vat && rentBasis === 'unknown') {
        throw new Error('finance_rent_vat_basis_required');
      }
      if (lease.include_vat && rentBasis !== 'unknown') {
        await updateLeaseRentAmountBasis(lease.id, rentBasis);
      }
      const n = await generateRentCharges(lease.id, genFrom, genTo);
      return n > 0 ? `נוצרו ${n} חיובי שכירות` : 'כל חיובי השכירות לתקופה כבר קיימים';
    });

  const addCheck = () =>
    run(async () => {
      if (!managerId || !checkNumber.trim() || !(Number(checkAmount) > 0) || !checkDue) {
        throw new Error('finance_invalid_amount');
      }
      await createCheck({
        managerId,
        tenantId,
        leaseId: lease?.id,
        checkNumber,
        amount: Number(checkAmount),
        dueDate: checkDue,
      });
      setCheckNumber('');
      setCheckAmount('');
      setCheckDue('');
      return 'הצ׳ק נרשם כתשלום צפוי';
    });

  // A check becomes a receipt only when cleared; the key makes a repeated click a no-op.
  const clearCheck = (c: FinanceCheck) =>
    run(async () => {
      await recordReceipt({
        idempotencyKey: `check-cleared-${c.id}`,
        tenantId,
        leaseId: lease?.id,
        method: 'check',
        amount: c.amount,
        receivedAt: new Date().toISOString(),
        reference: `צ׳ק ${c.check_number}`,
        receiptType: 'payment',
        allocations: suggestFifoAllocations(openCharges, c.amount),
      });
      await updateCheckStatus(c.id, 'cleared');
      return 'הצ׳ק נפרע ונרשם כתקבול';
    });

  const allocateCredit = (r: FinanceReceipt) =>
    run(async () => {
      const lines = suggestFifoAllocations(openCharges, r.unallocated_amount);
      if (!lines.length) return 'אין חיובים פתוחים לשיוך';
      await allocateReceipt(r.id, lines);
      return 'הזיכוי שויך לחיובים';
    });

  const cancelReceipt = (r: FinanceReceipt) => {
    const reason = window.prompt('סיבת ביטול התקבול');
    if (!reason?.trim()) return;
    void run(async () => {
      await voidReceipt(r.id, reason);
      return 'התקבול בוטל';
    });
  };

  if (loading && !charges.length && !receipts.length) {
    return <p className="text-meta text-sm">טוען נתוני כספים…</p>;
  }

  return (
    <div className="space-y-4" data-testid="tenant-finance-panel">
      <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={AlertCircle}
          color="#ef4444"
          label="חוב פתוח (לתשלום עד היום)"
          value={formatFinanceKpiAmount(balance?.debt_amount, { loading, loadFailed: balanceLoadFailed, unknown: balanceUnknown })}
          loading={loading}
          active={financeFocus === 'debt'}
          onClick={() =>
            applyKpiFilter(() => {
              setFinanceFocus((f) => (f === 'debt' ? 'all' : 'debt'));
              document.getElementById('tenant-finance-charges')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
          }
        />
        <StatCard
          icon={CalendarClock}
          color="#f59e0b"
          label="חיובים עתידיים"
          value={formatFinanceKpiAmount(balance?.upcoming_amount, { loading, loadFailed: balanceLoadFailed, unknown: balanceUnknown })}
          loading={loading}
          active={financeFocus === 'upcoming'}
          onClick={() =>
            applyKpiFilter(() => {
              setFinanceFocus((f) => (f === 'upcoming' ? 'all' : 'upcoming'));
              document.getElementById('tenant-finance-charges')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
          }
        />
        <StatCard
          icon={Wallet}
          color="#10b981"
          label="זיכוי לשוכר"
          value={formatFinanceKpiAmount(balance?.credit_amount, { loading, loadFailed: balanceLoadFailed, unknown: balanceUnknown })}
          loading={loading}
          active={financeFocus === 'credit'}
          onClick={() =>
            applyKpiFilter(() => {
              setFinanceFocus((f) => (f === 'credit' ? 'all' : 'credit'));
              document.getElementById('tenant-finance-receipts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
          }
        />
        <StatCard
          icon={PiggyBank}
          color="#3b82f6"
          label="פיקדונות"
          value={formatFinanceKpiAmount(balance?.deposits_held, { loading, loadFailed: balanceLoadFailed, unknown: balanceUnknown })}
          loading={loading}
          active={financeFocus === 'deposits'}
          onClick={() =>
            applyKpiFilter(() => {
              setFinanceFocus((f) => (f === 'deposits' ? 'all' : 'deposits'));
              document.getElementById('tenant-finance-instruments')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
          }
        />
      </StatCardGrid>
      {!writesEnabled ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          כרטסת השוכר מוצגת לקריאה בלבד. כתיבת חיובים ותקבולים כבויה עד אישור נפרד. תצוגת סכומים: {modeLabel}.
        </p>
      ) : null}
      {balanceUnknown ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          {LEDGER_UNKNOWN_BALANCE_HE}
        </p>
      ) : null}
      {partialErrors.length > 0 && !error ? <FinancePartialLoadBanner parts={partialErrors} /> : null}
      <div data-testid="tenant-finance-balance" className="sr-only">
        {JSON.stringify(balance ?? {})}
      </div>

      <div className="flex flex-wrap gap-2">
        {writesEnabled ? (
        <Button type="button" size="sm" onClick={() => setReceiptOpen(true)} disabled={busy}>
          <Receipt className="h-4 w-4" />
          רישום תקבול
        </Button>
        ) : null}
        {writesEnabled ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setChargeOpen(true)} disabled={busy || !managerId}>
          <Plus className="h-4 w-4" />
          הוספת חיוב
        </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`tenant-charges-${tenantId}.csv`, chargesToCsv(filteredCharges))}>
          ייצוא חיובים
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`tenant-receipts-${tenantId}.csv`, receiptsToCsv(filteredReceipts))}>
          ייצוא תקבולים
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => downloadCsv(`tenant-ledger-${tenantId}.csv`, tenantLedgerToCsv(filteredCharges, filteredReceipts))}
        >
          ייצוא כרטסת
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2" data-testid="tenant-finance-filters">
        <FinanceDateRangeFilters
          from={filterFrom}
          to={filterTo}
          onFromChange={setFilterFrom}
          onToChange={setFilterTo}
          className="flex-1 min-w-0"
        />
        <select className={FINANCE_FIELD_CLASS} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="סוג חיוב">
          <option value="">כל סוגי החיוב</option>
          {(Object.keys(CHARGE_CATEGORY_LABELS) as (keyof typeof CHARGE_CATEGORY_LABELS)[]).map((k) => (
            <option key={k} value={k}>
              {CHARGE_CATEGORY_LABELS[k]}
            </option>
          ))}
        </select>
        <select className={FINANCE_FIELD_CLASS} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="סטטוס חיוב">
          <option value="">כל הסטטוסים</option>
          {(Object.keys(CHARGE_STATUS_LABELS) as (keyof typeof CHARGE_STATUS_LABELS)[]).map((k) => (
            <option key={k} value={k}>
              {CHARGE_STATUS_LABELS[k]}
            </option>
          ))}
        </select>
        {propertyOptions.length > 1 ? (
          <SearchableSelect
            label="נכס"
            value={propertyFilter || null}
            placeholder="כל הנכסים"
            options={propertyOptions.map(([id, title]) => ({ id, title }))}
            onChange={(id) => setPropertyFilter(id ?? '')}
          />
        ) : null}
        {leases.length > 1 ? (
          <SearchableSelect
            label="חוזה"
            value={leaseFilter || null}
            placeholder="כל החוזים"
            options={leases.map((l) => ({
              id: l.id,
              title: `${fmtDate(l.start_date)} – ${fmtDate(l.end_date)}`,
              subtitle: l.property_title,
            }))}
            onChange={(id) => setLeaseFilter(id ?? '')}
          />
        ) : null}
      </div>
      {notice ? <p className="text-sm text-success">{notice}</p> : null}
      {error ? <FinancePanelError error={error} onRetry={() => void load()} action="טעינת כרטסת שוכר" /> : null}

      {writesEnabled && lease ? (
        <DetailSection title="הפקת חיובי שכירות מהחוזה">
          <div className="grid gap-2 sm:grid-cols-4">
            {leases.length > 1 ? (
              <SearchableSelect
                label="חוזה"
                value={lease.id}
                options={leases.map((l) => ({
                  id: l.id,
                  title: `${fmtDate(l.start_date)} – ${fmtDate(l.end_date)}`,
                  subtitle: l.property_title,
                }))}
                onChange={(id) => {
                  if (id) setLeaseId(id);
                }}
              />
            ) : null}
            <input
              aria-label="מתאריך"
              name="rent-from"
              type="date"
              className={FINANCE_FIELD_CLASS}
              value={genFrom}
              onChange={(e) => setGenFrom(e.target.value)}
            />
            <input
              aria-label="עד תאריך"
              name="rent-to"
              type="date"
              className={FINANCE_FIELD_CLASS}
              value={genTo}
              onChange={(e) => setGenTo(e.target.value)}
            />
            {lease.include_vat ? (
              <select
                aria-label="בסיס סכום שכירות"
                name="rent-amount-basis"
                className={FINANCE_FIELD_CLASS}
                value={rentBasis}
                onChange={(e) => setRentBasis(e.target.value as 'net' | 'gross' | 'unknown')}
              >
                <option value="unknown">בחרו פעם אחת — דמי השכירות בחוזה כוללים מע״מ?</option>
                <option value="net">לפני מע״מ (נטו)</option>
                <option value="gross">כולל מע״מ (ברוטו)</option>
              </select>
            ) : null}
          </div>
          <Button type="button" size="sm" variant="outline" className="mt-2" onClick={generate} disabled={busy}>
            הפקת חיובים
          </Button>
          <p className="text-meta mt-1 text-xs">לא משנה את החוזה. חודש שכבר חויב לא ייווצר שוב.</p>
        </DetailSection>
      ) : null}

      <div id="tenant-finance-charges">
      <DetailSection title={`חיובים (${filteredCharges.length})`}>
        {filteredCharges.length === 0 ? (
          <p className="text-meta text-sm">אין חיובים.</p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto" data-testid="tenant-finance-charges">
            {filteredCharges.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
                <span>
                  {fmtDate(c.due_date)}
                  {c.period_start ? ` · תקופה ${fmtDate(c.period_start)}` : ''}
                  {' · '}
                  {CHARGE_CATEGORY_LABELS[c.category]} · {c.description}
                  {c.metadata && (c.metadata as { source?: string }).source === 'meter' ? (
                    <Badge variant="primary" className="ms-1">
                      מונה
                    </Badge>
                  ) : null}
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-medium">{formatLedgerChargeAmount(c, showIncludingVat)}</span>
                  {ledgerChargeVatCaption(c, showIncludingVat) ? (
                    <span className="text-meta text-xs">{ledgerChargeVatCaption(c, showIncludingVat)}</span>
                  ) : null}
                  {c.remaining_amount > 0 && c.remaining_amount < c.amount ? (
                    <span className="text-meta text-xs">יתרה {formatCurrency(c.remaining_amount)}</span>
                  ) : null}
                  <Badge variant={c.status === 'paid' ? 'success' : c.status === 'partially_paid' ? 'warning' : 'outline'}>
                    {CHARGE_STATUS_LABELS[c.status]}
                  </Badge>
                  {writesEnabled && c.status === 'open' && c.paid_amount === 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        const reason = window.prompt('סיבת ביטול החיוב');
                        if (!reason?.trim()) return;
                        void run(async () => {
                          await voidCharge(c.id);
                          return 'החיוב בוטל';
                        });
                      }}
                    >
                      ביטול חיוב
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
      </div>

      <div id="tenant-finance-receipts">
      <DetailSection title={`תקבולים (${receipts.length})`}>
        {receipts.length === 0 ? (
          <p className="text-meta text-sm">לא נרשמו תקבולים.</p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto" data-testid="tenant-finance-receipts">
            {receipts.map((r) => (
              <li key={r.id} className="rounded-lg border border-border/60 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <Banknote className="h-4 w-4 text-success" />
                    {fmtDate(r.received_at)} · {PAYMENT_METHOD_LABELS[r.method]} · {RECEIPT_TYPE_LABELS[r.receipt_type]}
                    {r.reference ? <span className="text-meta">({r.reference})</span> : null}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={r.status === 'void' ? 'font-medium line-through' : 'font-medium'}>{formatCurrency(r.amount)}</span>
                    <Badge variant={r.status === 'void' ? 'destructive' : r.status === 'allocated' ? 'success' : 'outline'}>
                      {RECEIPT_STATUS_LABELS[r.status]}
                    </Badge>
                  </span>
                </div>
                {writesEnabled && r.status !== 'void' ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {r.receipt_type === 'payment' && r.unallocated_amount > 0 ? (
                      <>
                        <span className="text-meta text-xs">לא משויך {formatCurrency(r.unallocated_amount)}</span>
                        <Button type="button" size="sm" variant="ghost" onClick={() => allocateCredit(r)} disabled={busy}>
                          שיוך זיכוי לחיובים
                        </Button>
                      </>
                    ) : null}
                    <Button type="button" size="sm" variant="ghost" onClick={() => cancelReceipt(r)} disabled={busy}>
                      ביטול תקבול
                    </Button>
                  </div>
                ) : r.void_reason ? (
                  <p className="text-meta mt-1 text-xs">סיבת ביטול: {r.void_reason}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
      </div>

      <DetailSection title={`צ׳קים (${checks.length})`}>
        {writesEnabled ? (
        <div className="grid gap-2 sm:grid-cols-4">
          <input
            aria-label="מס׳ צ׳ק"
            name="check-number"
            placeholder="מס׳ צ׳ק"
            className={FINANCE_FIELD_CLASS}
            value={checkNumber}
            onChange={(e) => setCheckNumber(e.target.value)}
          />
          <MoneyInput
            name="check-amount"
            aria-label="סכום צ׳ק"
            decimals={2}
            dense
            value={checkAmount}
            onChange={setCheckAmount}
            placeholder="סכום"
            className="space-y-0"
          />
          <input
            aria-label="תאריך פירעון"
            name="check-due"
            type="date"
            className={FINANCE_FIELD_CLASS}
            value={checkDue}
            onChange={(e) => setCheckDue(e.target.value)}
          />
          <Button type="button" size="sm" variant="outline" onClick={addCheck} disabled={busy || !managerId}>
            רישום צ׳ק
          </Button>
        </div>
        ) : null}
        {checks.length > 0 ? (
          <ul className="mt-3 space-y-2" data-testid="tenant-finance-checks">
            {checks.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
                <span>
                  צ׳ק {c.check_number} · פירעון {fmtDate(c.due_date)} · {formatCurrency(c.amount)}
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant={c.status === 'cleared' ? 'success' : c.status === 'bounced' ? 'destructive' : 'outline'}>
                    {CHECK_STATUS_LABELS[c.status]}
                  </Badge>
                  {writesEnabled && c.status === 'received' ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => run(async () => updateCheckStatus(c.id, 'deposited'))} disabled={busy}>
                      הופקד
                    </Button>
                  ) : null}
                  {writesEnabled && (c.status === 'received' || c.status === 'deposited') ? (
                    <>
                      <Button type="button" size="sm" variant="ghost" onClick={() => clearCheck(c)} disabled={busy}>
                        נפרע
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => run(async () => updateCheckStatus(c.id, 'bounced'))} disabled={busy}>
                        חזר
                      </Button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-meta mt-2 text-xs">צ׳ק דחוי הוא תשלום צפוי בלבד — נרשם כתקבול רק לאחר פירעון.</p>
      </DetailSection>

      <div id="tenant-finance-instruments">
        <TenantFinanceInstrumentsSection tenantId={tenantId} managerId={managerId} lease={lease} onRefresh={() => void load()} />
      </div>

      <DetailSection title={`תיעוד פעולות (${audit.length})`}>
        {audit.length === 0 ? (
          <p className="text-meta text-sm">אין פעולות כרטסת מתועדות לשוכר זה.</p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {audit.map((row) => (
              <li key={row.id}>
                {fmtDate(row.created_at)} · {row.action} · {row.entity_type === 'billing_charges' ? 'חיוב' : row.entity_type === 'payment_receipts' ? 'תקבול' : 'רשומה כספית'}
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      {writesEnabled ? (
      <RecordReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        onSaved={() => void load()}
        tenantId={tenantId}
        leaseId={lease?.id}
        openCharges={openCharges}
      />
      ) : null}
      {writesEnabled && managerId ? (
        <AddChargeModal
          open={chargeOpen}
          onClose={() => setChargeOpen(false)}
          onSaved={() => void load()}
          managerId={managerId}
          tenantId={tenantId}
          leaseId={lease?.id}
          propertyId={lease?.property_id}
          unitId={lease?.unit_id}
        />
      ) : null}
    </div>
  );
}
