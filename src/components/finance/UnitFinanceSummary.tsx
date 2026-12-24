import { useCallback, useEffect, useState } from 'react';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { CHARGE_CATEGORY_LABELS, CHARGE_STATUS_LABELS } from '../../lib/finance/ledger';
import { formatLedgerChargeAmount } from '../../lib/finance/ledgerDisplay';
import { LEDGER_UNKNOWN_BALANCE_HE, ledgerBalanceKnown } from '../../lib/finance/ledgerBalanceKnown';
import { fetchUnitLedger, type FinanceCharge, type FinanceReceipt } from '../../lib/services/financeLedgerService';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import { FinancePanelError } from './FinancePanelError';
import { isFinanceLedgerReadEnabled } from '../../lib/productCapabilities';

export function UnitFinanceSummary({ unitId }: { unitId: string }) {
  const { showIncludingVat } = useRentDisplay();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown | null>(null);
  const [charges, setCharges] = useState<FinanceCharge[]>([]);
  const [receipts, setReceipts] = useState<FinanceReceipt[]>([]);
  const [tenantLabels, setTenantLabels] = useState<Record<string, string>>({});
  const [unitLabel, setUnitLabel] = useState('יחידה');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUnitLedger(unitId);
      setCharges(data.charges);
      setReceipts(data.receipts);
      setTenantLabels(data.tenantLabels);
      setUnitLabel(data.unitLabel);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isFinanceLedgerReadEnabled()) return null;

  const known = ledgerBalanceKnown({ chargeCount: charges.length, receiptCount: receipts.length });

  return (
    <div className="mt-3 space-y-2" data-testid="unit-finance-summary">
      <p className="text-sm font-medium">כרטסת יחידה · {unitLabel}</p>
      {loading ? <p className="text-meta text-sm">טוען כרטסת יחידה…</p> : null}
      {error ? <FinancePanelError error={error} onRetry={() => void load()} action="טעינת כרטסת יחידה" /> : null}
      {!loading && !error && !known ? (
        <p className="text-meta text-sm">{LEDGER_UNKNOWN_BALANCE_HE}</p>
      ) : null}
      {!loading && known ? (
        <>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {charges.map((c) => (
              <li key={c.id}>
                {formatBusinessDate(c.due_date)} · {CHARGE_CATEGORY_LABELS[c.category]} · {formatLedgerChargeAmount(c, showIncludingVat)} ·{' '}
                {CHARGE_STATUS_LABELS[c.status]}
                {c.tenant_id ? ` · ${tenantLabels[c.tenant_id] ?? 'שוכר'}` : ''}
              </li>
            ))}
          </ul>
          <p className="text-meta text-xs">
            תקבולים ליחידה: {receipts.length}
            {receipts[0] ? ` · אחרון ${formatCurrency(receipts[0].amount)}` : ''}
          </p>
        </>
      ) : null}
    </div>
  );
}
