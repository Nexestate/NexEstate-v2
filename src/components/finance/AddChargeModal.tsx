import { useEffect, useState } from 'react';
import {
  CHARGE_CATEGORY_LABELS,
  CHARGE_FREQUENCY_LABELS,
  PAYEE_TYPE_LABELS,
  financeErrorMessage,
  vatBreakdown,
  type FinanceChargeCategory,
  type FinanceChargeFrequency,
  type FinancePayeeType,
} from '../../lib/finance/ledger';
import { createCharge } from '../../lib/services/financeLedgerService';
import { formatCurrency } from '../../lib/utils';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  managerId: string;
  tenantId: string;
  leaseId?: string | null;
  propertyId?: string | null;
  unitId?: string | null;
};

const FREQUENCIES: FinanceChargeFrequency[] = ['one_time', 'monthly', 'quarterly', 'yearly', 'consumption'];

export function AddChargeModal({ open, onClose, onSaved, managerId, tenantId, leaseId, propertyId, unitId }: Props) {
  const [category, setCategory] = useState<FinanceChargeCategory>('management_fee');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<FinanceChargeFrequency>('one_time');
  const [dueDate, setDueDate] = useState('');
  const [vatRate, setVatRate] = useState('');
  const [basis, setBasis] = useState<'net' | 'gross'>('net');
  const [payee, setPayee] = useState<FinancePayeeType>('landlord');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory('management_fee');
    setDescription('');
    setAmount('');
    setFrequency('one_time');
    setDueDate(new Date().toISOString().slice(0, 10));
    setVatRate('');
    setBasis('net');
    setPayee('landlord');
    setError(null);
  }, [open]);

  const amountNum = Number(amount);
  const vat = amountNum > 0 && Number(vatRate) > 0 ? vatBreakdown(amountNum, Number(vatRate), basis) : null;

  const submit = async () => {
    if (!(amountNum > 0)) {
      setError('יש להזין סכום חיובי');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createCharge({
        managerId,
        tenantId,
        leaseId,
        propertyId,
        unitId,
        category,
        description: description.trim() || CHARGE_CATEGORY_LABELS[category],
        amount: vat ? vat.gross : amountNum,
        frequency,
        dueDate,
        vatRate: Number(vatRate) > 0 ? Number(vatRate) : null,
        amountBasis: basis,
        payeeType: payee,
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
    <Modal open={open} onClose={onClose} title="הוספת חיוב" size="lg">
      <div className="space-y-4" dir="rtl">
        <p className="text-meta text-xs">חיוב הוא סכום לתשלום — לא כסף שהתקבל. אינו משנה את שכ״ד בחוזה.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>סוג חיוב</span>
            <select
              name="charge-category"
              className={FINANCE_FIELD_CLASS}
              value={category}
              onChange={(e) => setCategory(e.target.value as FinanceChargeCategory)}
            >
              {(Object.keys(CHARGE_CATEGORY_LABELS) as FinanceChargeCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CHARGE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>תיאור</span>
            <input
              name="charge-description"
              className={FINANCE_FIELD_CLASS}
              value={description}
              placeholder={CHARGE_CATEGORY_LABELS[category]}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>סכום (₪)</span>
            <input
              name="charge-amount"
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
            <span>תאריך לתשלום</span>
            <input
              name="charge-due"
              type="date"
              className={FINANCE_FIELD_CLASS}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>תדירות</span>
            <select
              name="charge-frequency"
              className={FINANCE_FIELD_CLASS}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as FinanceChargeFrequency)}
            >
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {CHARGE_FREQUENCY_LABELS[f]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>לטובת</span>
            <select
              name="charge-payee"
              className={FINANCE_FIELD_CLASS}
              value={payee}
              onChange={(e) => setPayee(e.target.value as FinancePayeeType)}
            >
              {(Object.keys(PAYEE_TYPE_LABELS) as FinancePayeeType[]).map((p) => (
                <option key={p} value={p}>
                  {PAYEE_TYPE_LABELS[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>מע״מ (%)</span>
            <input
              name="charge-vat"
              type="number"
              min="0"
              max="100"
              step="0.01"
              className={FINANCE_FIELD_CLASS}
              value={vatRate}
              placeholder="ללא"
              onChange={(e) => setVatRate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>הסכום שהוזן הוא</span>
            <select
              name="charge-basis"
              className={FINANCE_FIELD_CLASS}
              value={basis}
              onChange={(e) => setBasis(e.target.value as 'net' | 'gross')}
            >
              <option value="net">לפני מע״מ</option>
              <option value="gross">כולל מע״מ</option>
            </select>
          </label>
        </div>
        {vat ? (
          <p className="text-meta text-xs">
            לפני מע״מ {formatCurrency(vat.net)} · מע״מ {formatCurrency(vat.vat)} · כולל {formatCurrency(vat.gross)}
          </p>
        ) : null}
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
            {saving ? 'שומר…' : 'שמירת חיוב'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
