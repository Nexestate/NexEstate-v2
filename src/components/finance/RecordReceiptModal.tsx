import { useEffect, useMemo, useState } from 'react';
import {
  CHARGE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  RECEIPT_TYPE_LABELS,
  financeErrorMessage,
  suggestFifoAllocations,
  validateAllocations,
  type FinancePaymentMethod,
  type FinanceReceiptType,
} from '../../lib/finance/ledger';
import { recordReceipt, type FinanceCharge } from '../../lib/services/financeLedgerService';
import { formatCurrency } from '../../lib/utils';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  tenantId: string;
  leaseId?: string | null;
  openCharges: FinanceCharge[];
};

const MANUAL_METHODS: FinancePaymentMethod[] = [
  'bank_transfer',
  'cash',
  'check',
  'bit',
  'paybox',
  'card',
  'bank_standing_order',
  'card_standing_order',
  'other',
];

export function RecordReceiptModal({ open, onClose, onSaved, tenantId, leaseId, openCharges }: Props) {
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<FinancePaymentMethod>('bank_transfer');
  const [receiptType, setReceiptType] = useState<FinanceReceiptType>('payment');
  const [receivedAt, setReceivedAt] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setIdempotencyKey(crypto.randomUUID());
    setAmount('');
    setMethod('bank_transfer');
    setReceiptType('payment');
    setReceivedAt(new Date().toISOString().slice(0, 10));
    setReference('');
    setLines({});
    setError(null);
  }, [open]);

  const amountNum = Number(amount);
  const allocations = useMemo(
    () =>
      Object.entries(lines)
        .map(([charge_id, v]) => ({ charge_id, amount: Number(v) }))
        .filter((l) => l.amount > 0),
    [lines],
  );
  const check = validateAllocations(openCharges, allocations, amountNum);

  const autoAllocate = () => {
    const suggestion = suggestFifoAllocations(openCharges, amountNum || 0);
    setLines(Object.fromEntries(suggestion.map((l) => [l.charge_id, String(l.amount)])));
  };

  const submit = async () => {
    if (receiptType === 'payment' && !check.ok) {
      setError(check.error);
      return;
    }
    if (!(amountNum > 0)) {
      setError('יש להזין סכום חיובי');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await recordReceipt({
        idempotencyKey,
        tenantId,
        leaseId,
        method,
        amount: amountNum,
        receivedAt: new Date(`${receivedAt}T12:00:00`).toISOString(),
        reference,
        receiptType,
        allocations: receiptType === 'payment' ? allocations : [],
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(financeErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="רישום תקבול" size="lg">
      <div className="space-y-4" dir="rtl">
        <p className="text-meta text-xs">רישום ידני של כסף שהתקבל בפועל. אינו מפיק קבלה או מסמך חשבונאי.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>סכום (₪)</span>
            <input
              name="receipt-amount"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className={FINANCE_FIELD_CLASS}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>אמצעי תשלום</span>
            <select
              name="receipt-method"
              className={FINANCE_FIELD_CLASS}
              value={method}
              onChange={(e) => setMethod(e.target.value as FinancePaymentMethod)}
            >
              {MANUAL_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>סוג</span>
            <select
              name="receipt-type"
              className={FINANCE_FIELD_CLASS}
              value={receiptType}
              onChange={(e) => setReceiptType(e.target.value as FinanceReceiptType)}
            >
              {(Object.keys(RECEIPT_TYPE_LABELS) as FinanceReceiptType[]).map((t) => (
                <option key={t} value={t}>
                  {RECEIPT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>תאריך קבלה</span>
            <input
              name="receipt-date"
              type="date"
              className={FINANCE_FIELD_CLASS}
              value={receivedAt}
              onChange={(e) => setReceivedAt(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span>אסמכתא (מס׳ העברה / צ׳ק)</span>
            <input
              name="receipt-reference"
              className={FINANCE_FIELD_CLASS}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
        </div>

        {receiptType === 'payment' ? (
          <div className="space-y-2 rounded-xl border border-border/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">שיוך לחיובים פתוחים</h4>
              <Button type="button" size="sm" variant="outline" onClick={autoAllocate} disabled={!(amountNum > 0)}>
                שיוך אוטומטי (ישן קודם)
              </Button>
            </div>
            {openCharges.length === 0 ? (
              <p className="text-meta text-sm">אין חיובים פתוחים — התקבול יירשם כזיכוי.</p>
            ) : (
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {openCharges.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      {new Date(c.due_date).toLocaleDateString('he-IL')} · {CHARGE_CATEGORY_LABELS[c.category]} · {c.description}
                      <span className="text-meta ms-2">יתרה {formatCurrency(c.remaining_amount)}</span>
                    </span>
                    <input
                      aria-label={`שיוך ל${c.description}`}
                      data-charge-id={c.id}
                      type="number"
                      min="0"
                      step="0.01"
                      className={`${FINANCE_FIELD_CLASS} max-w-28`}
                      value={lines[c.id] ?? ''}
                      onChange={(e) => setLines((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    />
                  </li>
                ))}
              </ul>
            )}
            {check.ok ? (
              <p className="text-meta text-xs" data-testid="receipt-allocation-summary">
                משויך {formatCurrency(check.allocated)} · זיכוי לשוכר {formatCurrency(check.credit)}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-meta text-sm">פיקדון או תשלום ישיר לספק אינם מקטינים את חוב השכירות.</p>
        )}

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button type="button" onClick={submit} disabled={saving}>
            {saving ? 'שומר…' : 'שמירת תקבול'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
