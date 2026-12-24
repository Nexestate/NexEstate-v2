import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { financeErrorMessage } from '../../lib/finance/ledger';
import {
  chargeMeterReading,
  confirmMeterReading,
  createPropertyMeter,
  fetchMeterReadings,
  fetchPropertyMeters,
  meterKindLabel,
  recordMeterReading,
  type FinanceMeterKind,
  type MeterReading,
  type PropertyMeter,
} from '../../lib/services/financeLedgerService';
import { formatCurrency } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DetailSection } from '../ui/DetailPanel';
import { ProcessFlowSteps } from '../ui/ProcessFlowSteps';
import { FINANCE_FIELD_COMPACT_CLASS } from './financeFieldClass';
import { FinancePanelError } from './FinancePanelError';
import { MeterSharedAllocationPanel } from './MeterSharedAllocationPanel';
import { MeterTariffsPanel } from './MeterTariffsPanel';
import { isFinanceLedgerEnabled } from '../../lib/productCapabilities';

const READING_STATUS: Record<MeterReading['status'], string> = {
  draft: 'נשמרה — ממתין לאישור',
  confirmed: 'אושרה — מוכנה לחיוב',
  charged: 'חויבה לשוכר',
  void: 'בוטלה',
};

const METER_FLOW = [
  { title: 'הזנת קריאת מונה', description: 'קודמת, נוכחית ותאריך' },
  { title: 'בדיקה ואישור הצריכה', description: 'וידוא צריכה ותעריף' },
  { title: 'יצירת חיוב לשוכר', description: 'רק לאחר אישור' },
] as const;

type Props = { propertyId: string };

export function PropertyMetersSection({ propertyId }: Props) {
  const { user } = useAuth();
  const managerId = user?.id;
  const writesEnabled = isFinanceLedgerEnabled();
  const [meters, setMeters] = useState<PropertyMeter[]>([]);
  const [readingsByMeter, setReadingsByMeter] = useState<Record<string, MeterReading[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<FinanceMeterKind>('electricity');
  const [meterNumber, setMeterNumber] = useState('');
  const [label, setLabel] = useState('');
  const [isShared, setIsShared] = useState(false);
  const [activeMeter, setActiveMeter] = useState<string | null>(null);
  const [prevReading, setPrevReading] = useState('');
  const [currReading, setCurrReading] = useState('');
  const [tariff, setTariff] = useState('');
  const [readingDate, setReadingDate] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await fetchPropertyMeters(propertyId);
      setMeters(list);
      const pairs = await Promise.all(list.map(async (m) => [m.id, await fetchMeterReadings(m.id)] as const));
      setReadingsByMeter(Object.fromEntries(pairs));
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addMeter = async () => {
    if (!managerId || !meterNumber.trim()) return;
    setError(null);
    try {
      await createPropertyMeter({ managerId, propertyId, kind, meterNumber, label, isShared });
      setMeterNumber('');
      setLabel('');
      await load();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  const addReading = async (meter: PropertyMeter) => {
    if (!managerId) return;
    const p = Number(prevReading);
    const c = Number(currReading);
    if (!(c >= p) || !readingDate) {
      setError('קריאה לא תקינה — הקריאה הנוכחית חייבת להיות גדולה או שווה לקודמת.');
      return;
    }
    setError(null);
    try {
      await recordMeterReading({
        managerId,
        meterId: meter.id,
        previousReading: p,
        currentReading: c,
        readingDate,
        tariffPerUnit: tariff.trim() ? Number(tariff) : null,
      });
      setPrevReading('');
      setCurrReading('');
      setTariff('');
      setActiveMeter(null);
      await load();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  const confirm = async (readingId: string) => {
    setError(null);
    try {
      await confirmMeterReading(readingId);
      await load();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  const charge = async (readingId: string) => {
    setError(null);
    try {
      await chargeMeterReading(readingId);
      await load();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  if (!managerId) return null;

  return (
    <div data-testid="property-meters-section">
      <DetailSection title="מונים וצריכה">
        <ProcessFlowSteps steps={[...METER_FLOW]} className="mb-3" />
        <p className="text-muted-foreground mb-4 text-xs leading-relaxed">
          לאחר אישור הצריכה ניתן ליצור חיוב לשוכר. המערכת מונעת חיוב כפול עבור אותה קריאה.
        </p>
        {error ? (
          <div className="mb-2">
            <FinancePanelError error={error} onRetry={() => void load()} action="טעינת מונים" />
          </div>
        ) : null}

        {writesEnabled ? (
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground font-medium">סוג מונה</span>
            <select className={FINANCE_FIELD_COMPACT_CLASS} value={kind} onChange={(e) => setKind(e.target.value as FinanceMeterKind)}>
              <option value="electricity">חשמל</option>
              <option value="water">מים</option>
              <option value="gas">גז</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground font-medium">מספר מונה</span>
            <input className={FINANCE_FIELD_COMPACT_CLASS} value={meterNumber} onChange={(e) => setMeterNumber(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground font-medium">תיאור (אופציונלי)</span>
            <input className={FINANCE_FIELD_COMPACT_CLASS} value={label} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <label className="flex min-h-10 items-center gap-2 text-xs">
            <input type="checkbox" checked={isShared} onChange={(e) => setIsShared(e.target.checked)} />
            מונה משותף (חלוקה בין יחידות)
          </label>
          <Button type="button" size="sm" className="sm:col-span-2 lg:col-span-1" onClick={() => void addMeter()} disabled={!meterNumber.trim()}>
            <Plus className="h-4 w-4" />
            הוספת מונה
          </Button>
        </div>
        ) : (
          <p className="text-meta mb-3 text-xs">קריאת מונים זמינה. הוספה, אישור וחיוב כבויים עד הפעלת כתיבת הכרטסת.</p>
        )}

        <ul className="space-y-3">
          {meters.map((m) => {
            const readings = readingsByMeter[m.id] ?? [];
            const last = readings[0];
            return (
              <li key={m.id} className="rounded-xl border border-border/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {meterKindLabel(m.kind)} · {m.meter_number}
                      {m.label ? ` — ${m.label}` : ''}
                      {m.is_shared ? ' · משותף' : ''}
                    </p>
                    <MeterTariffsPanel managerId={managerId} meterId={m.id} />
                    {last ? (
                      <p className="text-meta text-xs">
                        קריאה אחרונה: {last.reading_date} · צריכה {last.consumption}{' '}
                        {last.amount != null ? `· סכום ${formatCurrency(last.amount)}` : ''}
                      </p>
                    ) : (
                      <p className="text-meta text-xs">עדיין אין קריאות למונה זה</p>
                    )}
                  </div>
                  {writesEnabled ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => setActiveMeter(activeMeter === m.id ? null : m.id)}>
                    קריאה חדשה
                  </Button>
                  ) : null}
                </div>

                {writesEnabled && activeMeter === m.id ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">קריאה קודמת</span>
                      <input className={FINANCE_FIELD_COMPACT_CLASS} value={prevReading} onChange={(e) => setPrevReading(e.target.value)} inputMode="decimal" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">קריאה חדשה</span>
                      <input className={FINANCE_FIELD_COMPACT_CLASS} value={currReading} onChange={(e) => setCurrReading(e.target.value)} inputMode="decimal" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">תאריך קריאה</span>
                      <input type="date" className={FINANCE_FIELD_COMPACT_CLASS} value={readingDate} onChange={(e) => setReadingDate(e.target.value)} />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">תעריף ליחידה</span>
                      <input className={FINANCE_FIELD_COMPACT_CLASS} value={tariff} onChange={(e) => setTariff(e.target.value)} inputMode="decimal" />
                    </label>
                    <Button type="button" size="sm" className="self-end" onClick={() => void addReading(m)}>
                      שמירת קריאה
                    </Button>
                  </div>
                ) : null}

                {readings.length > 0 ? (
                  <ul className="mt-2 space-y-2 text-sm">
                    {readings.slice(0, 8).map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-2 border-t border-border/40 pt-2">
                        <span className="text-muted-foreground tabular-nums">{r.reading_date}</span>
                        <span className="tabular-nums" dir="ltr">
                          {r.previous_reading} – {r.current_reading}
                        </span>
                        <span className="text-meta text-xs">צריכה {r.consumption}</span>
                        {r.amount != null ? <span className="font-medium tabular-nums">{formatCurrency(r.amount)}</span> : null}
                        <Badge variant={r.status === 'draft' ? 'outline' : r.status === 'charged' ? 'success' : 'default'}>
                          {READING_STATUS[r.status]}
                        </Badge>
                        {writesEnabled && r.status === 'draft' ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => void confirm(r.id)}>
                            אישור צריכה
                          </Button>
                        ) : null}
                        {writesEnabled && r.status === 'confirmed' ? (
                          <Button type="button" size="sm" onClick={() => void charge(r.id)} data-testid="meter-charge-btn">
                            יצירת חיוב
                          </Button>
                        ) : null}
                        {r.status === 'charged' ? (
                          <span className="text-success text-xs">כבר נוצר חיוב לקריאה זו</span>
                        ) : null}
                        {m.is_shared && r.status !== 'charged' ? (
                          <MeterSharedAllocationPanel managerId={managerId} propertyId={propertyId} readingId={r.id} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </DetailSection>
    </div>
  );
}