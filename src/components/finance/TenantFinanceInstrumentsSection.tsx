import { useCallback, useEffect, useState } from 'react';
import {
  CHARGE_CATEGORY_LABELS,
  CHARGE_FREQUENCY_LABELS,
  PAYMENT_METHOD_LABELS,
  financeErrorMessage,
  type FinanceChargeCategory,
  type FinancePaymentMethod,
} from '../../lib/finance/ledger';
import {
  createCatalogItem,
  createChargeFromCatalog,
  generateAncillaryCharges,
  subscribeLeaseCatalog,
  createPaymentInstrument,
  createStandingOrder,
  deactivateCatalogItem,
  fetchChargeCatalog,
  fetchPaymentInstruments,
  fetchStandingOrders,
  updateStandingOrderStatus,
  type ChargeCatalogItem,
  type PaymentInstrument,
  type StandingOrder,
} from '../../lib/services/financeLedgerService';
import { formatCurrency } from '../../lib/utils';
import type { Lease } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { MoneyInput } from '../ui/MoneyInput';
import { DetailSection } from '../ui/DetailPanel';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { isFinanceLedgerEnabled } from '../../lib/productCapabilities';

const SO_LABELS: Record<StandingOrder['status'], string> = {
  documented: 'מתועד (ידני)',
  active_integration: 'מחובר לספק',
  paused: 'מושהה',
  cancelled: 'בוטל',
  failed: 'חיוב נכשל',
};

const INSTRUMENT_KINDS: FinancePaymentMethod[] = [
  'bank_standing_order',
  'card_standing_order',
  'check',
  'bank_transfer',
  'cash',
  'bit',
  'paybox',
  'card',
  'other',
];

type Props = {
  tenantId: string;
  managerId?: string;
  lease?: Lease | null;
  onRefresh: () => void;
};

export function TenantFinanceInstrumentsSection({ tenantId, managerId, lease, onRefresh }: Props) {
  const writesEnabled = isFinanceLedgerEnabled();
  const [catalog, setCatalog] = useState<ChargeCatalogItem[]>([]);
  const [instruments, setInstruments] = useState<PaymentInstrument[]>([]);
  const [orders, setOrders] = useState<StandingOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [catLabel, setCatLabel] = useState('');
  const [catCategory, setCatCategory] = useState<FinanceChargeCategory>('management_fee');
  const [instKind, setInstKind] = useState<FinancePaymentMethod>('bank_transfer');
  const [instLabel, setInstLabel] = useState('');
  const [soKind, setSoKind] = useState<'bank_standing_order' | 'card_standing_order'>('bank_standing_order');
  const [soAmount, setSoAmount] = useState('');
  const [soDay, setSoDay] = useState('10');

  const load = useCallback(async () => {
    if (!managerId) return;
    try {
      const [c, i, o] = await Promise.all([
        fetchChargeCatalog(managerId),
        fetchPaymentInstruments(tenantId),
        fetchStandingOrders(tenantId),
      ]);
      setCatalog(c);
      setInstruments(i);
      setOrders(o);
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  }, [managerId, tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const postCatalogCharge = async (item: ChargeCatalogItem) => {
    if (!managerId || !lease) return;
    setError(null);
    try {
      const due = new Date().toISOString().slice(0, 10);
      await createChargeFromCatalog({
        managerId,
        tenantId,
        leaseId: lease.id,
        propertyId: lease.property_id,
        unitId: lease.unit_id,
        catalogItemId: item.id,
        category: item.category,
        description: item.label,
        amount: item.default_amount ?? 0,
        frequency: item.default_frequency,
        dueDate: due,
        vatRate: item.vat_rate,
        amountBasis: item.amount_basis,
        payeeType: 'landlord',
      });
      onRefresh();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  if (!managerId) return null;

  return (
    <div className="space-y-4" data-testid="tenant-finance-instruments">
      <DetailSection title="קטלוג חיובים נלווים">
        <p className="text-meta mb-2 text-xs">תבניות לחיובים חוזרים — הפקה ידנית לפי מנוי חוזה.</p>
        {writesEnabled && lease ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mb-2"
            onClick={() =>
              void (async () => {
                const month = new Date().toISOString().slice(0, 7) + '-01';
                const n = await generateAncillaryCharges(lease.id, month);
                onRefresh();
                setError(n > 0 ? null : 'אין מנויים פעילים או שכבר הופק לחודש זה');
              })()
            }
          >
            הפקת חיובי מנוי לחודש הנוכחי
          </Button>
        ) : null}
        {writesEnabled ? (
        <div className="grid gap-2 sm:grid-cols-4">
          <input
            name="catalog-label"
            placeholder="שם שירות מותאם"
            className={FINANCE_FIELD_CLASS}
            value={catLabel}
            onChange={(e) => setCatLabel(e.target.value)}
          />
          <select
            name="catalog-category"
            className={FINANCE_FIELD_CLASS}
            value={catCategory}
            onChange={(e) => setCatCategory(e.target.value as FinanceChargeCategory)}
          >
            {(Object.keys(CHARGE_CATEGORY_LABELS) as FinanceChargeCategory[]).map((k) => (
              <option key={k} value={k}>
                {CHARGE_CATEGORY_LABELS[k]}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              void (async () => {
                if (!catLabel.trim()) return;
                await createCatalogItem({
                  managerId,
                  category: catCategory,
                  label: catLabel,
                  defaultFrequency: 'monthly',
                  amountBasis: 'net',
                });
                setCatLabel('');
                await load();
              })()
            }
          >
            הוספה לקטלוג
          </Button>
        </div>
        ) : null}
        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm" data-testid="charge-catalog-list">
          {catalog.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 px-2 py-1">
              <span>
                {item.label} · {CHARGE_CATEGORY_LABELS[item.category]}
                {item.default_amount != null ? ` · ${formatCurrency(item.default_amount)}` : ''}
              </span>
              {writesEnabled ? (
              <span className="flex gap-1">
                {lease ? (
                  <>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void postCatalogCharge(item)}>
                      חיוב מהקטלוג
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void subscribeLeaseCatalog({ managerId, leaseId: lease.id, catalogItemId: item.id }).then(load)
                      }
                    >
                      מנוי חוזר
                    </Button>
                  </>
                ) : null}
                <Button type="button" size="sm" variant="ghost" onClick={() => void deactivateCatalogItem(item.id).then(load)}>
                  הסר
                </Button>
              </span>
              ) : null}
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title={`אמצעי תשלום (${instruments.length})`}>
        {writesEnabled ? (
        <div className="grid gap-2 sm:grid-cols-4">
          <select name="instrument-kind" className={FINANCE_FIELD_CLASS} value={instKind} onChange={(e) => setInstKind(e.target.value as FinancePaymentMethod)}>
            {INSTRUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {PAYMENT_METHOD_LABELS[k]}
              </option>
            ))}
          </select>
          <input name="instrument-label" placeholder="תיאור (אופציונלי)" className={FINANCE_FIELD_CLASS} value={instLabel} onChange={(e) => setInstLabel(e.target.value)} />
          <Button
            type="button"
            size="sm"
            onClick={() =>
              void createPaymentInstrument({
                managerId,
                tenantId,
                leaseId: lease?.id,
                kind: instKind,
                label: instLabel,
              }).then(() => {
                setInstLabel('');
                load();
              })
            }
          >
            הוספת אמצעי
          </Button>
        </div>
        ) : null}
        <ul className="mt-2 space-y-1 text-sm">
          {instruments.map((i) => (
            <li key={i.id}>
              {PAYMENT_METHOD_LABELS[i.kind]}
              {i.label ? ` — ${i.label}` : ''}
              {i.is_default ? <Badge variant="primary" className="ms-2">ברירת מחדל</Badge> : null}
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title={`הוראות קבע (${orders.length})`}>
        <p className="text-meta mb-2 text-xs">מעקב ידני בלבד — לא מחובר לספק ולא מחייב אוטומטית.</p>
        {writesEnabled ? (
        <div className="grid gap-2 sm:grid-cols-5">
          <select name="so-kind" className={FINANCE_FIELD_CLASS} value={soKind} onChange={(e) => setSoKind(e.target.value as typeof soKind)}>
            <option value="bank_standing_order">הוראת קבע בנקאית</option>
            <option value="card_standing_order">הוראת קבע אשראי</option>
          </select>
          <MoneyInput
            decimals={2}
            dense
            value={soAmount}
            onChange={setSoAmount}
            placeholder="סכום"
            className="space-y-0"
          />
          <input name="so-day" type="number" min="1" max="28" placeholder="יום חיוב" className={FINANCE_FIELD_CLASS} value={soDay} onChange={(e) => setSoDay(e.target.value)} />
          <Button
            type="button"
            size="sm"
            onClick={() =>
              void createStandingOrder({
                managerId,
                tenantId,
                leaseId: lease?.id,
                kind: soKind,
                amount: soAmount ? Number(soAmount) : null,
                frequency: 'monthly',
                billingDay: Number(soDay) || 10,
                startDate: new Date().toISOString().slice(0, 10),
              }).then(() => {
                setSoAmount('');
                load();
              })
            }
          >
            תיעוד הו״ק
          </Button>
        </div>
        ) : null}
        <ul className="mt-2 space-y-2 text-sm" data-testid="standing-orders-list">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 px-2 py-1">
              <span>
                {PAYMENT_METHOD_LABELS[o.kind]}
                {o.amount != null ? ` · ${formatCurrency(o.amount)}` : ''} · יום {o.billing_day ?? '—'} ·{' '}
                {CHARGE_FREQUENCY_LABELS[o.frequency]}
              </span>
              <span className="flex items-center gap-2">
                <Badge variant={o.status === 'documented' ? 'outline' : o.status === 'cancelled' ? 'destructive' : 'warning'}>
                  {SO_LABELS[o.status]}
                </Badge>
                {writesEnabled && o.status === 'documented' ? (
                  <>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void updateStandingOrderStatus(o.id, 'paused').then(load)}>
                      השהה
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void updateStandingOrderStatus(o.id, 'cancelled').then(load)}>
                      ביטול
                    </Button>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}