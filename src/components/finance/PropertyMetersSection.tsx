import { Gauge, Plus } from 'lucide-react';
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
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { FinancePanelError } from './FinancePanelError';
import { MeterSharedAllocationPanel } from './MeterSharedAllocationPanel';
import { MeterTariffsPanel } from './MeterTariffsPanel';

const READING_STATUS: Record<MeterReading['status'], string> = {
  draft: 'טיוטה',
  confirmed: 'מאושר',
  charged: 'חויב',
  void: 'בוטל',
};

type Props = { propertyId: string };

export function PropertyMetersSection({ propertyId }: Props) {
  const { user } = useAuth();
  const managerId = user?.id;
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
      setError('קריאות לא תקינות — הנוכחית חייבת להיות ≥ קודמת');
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
      <p className="text-meta mb-3 flex items-center gap-2 text-xs">
        <Gauge className="h-4 w-4" />
        קריאה → אישור ידני → חיוב נפרד (ללא חיוב אוטומטי כפול).
      </p>
      {error ? (
        <div className="mb-2">
          <FinancePanelError error={error} onRetry={() => void load()} action="טעינת מונים" />
        </div>
      ) : null}

      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <select className={FINANCE_FIELD_CLASS} value={kind} onChange={(e) => setKind(e.target.value as FinanceMeterKind)}>
          <option value="electricity">חשמל</option>
          <option value="water">מים</option>
          <option value="gas">גז</option>
        </select>
        <input className={FINANCE_FIELD_CLASS} placeholder="מספר מונה" value={meterNumber} onChange={(e) => setMeterNumber(e.target.value)} />
        <input className={FINANCE_FIELD_CLASS} placeholder="תיאור (אופציונלי)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={isShared} onChange={(e) => setIsShared(e.target.checked)} />
          מונה משותף (חלוקה לפני חיוב)
        </label>
        <Button type="button" size="sm" onClick={() => void addMeter()} disabled={!meterNumber.trim()}>
          <Plus className="h-4 w-4" />
          מונה
        </Button>
      </div>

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
                      אחרון: {last.reading_date} · צריכה {last.consumption}
                      {last.amount != null ? ` · ${formatCurrency(last.amount)}` : ''}
                    </p>
                  ) : (
                    <p className="text-meta text-xs">אין קריאות עדיין</p>
                  )}
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setActiveMeter(activeMeter === m.id ? null : m.id)}>
                  קריאה חדשה
                </Button>
              </div>

              {activeMeter === m.id ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-5">
                  <input
                    className={FINANCE_FIELD_CLASS}
                    placeholder="קודם"
                    value={prevReading}
                    onChange={(e) => setPrevReading(e.target.value)}
                  />
                  <input
                    className={FINANCE_FIELD_CLASS}
                    placeholder="נוכחי"
                    value={currReading}
                    onChange={(e) => setCurrReading(e.target.value)}
                  />
                  <input type="date" className={FINANCE_FIELD_CLASS} value={readingDate} onChange={(e) => setReadingDate(e.target.value)} />
                  <input className={FINANCE_FIELD_CLASS} placeholder="תעריף ליחידה" value={tariff} onChange={(e) => setTariff(e.target.value)} />
                  <Button type="button" size="sm" onClick={() => void addReading(m)}>
                    שמור טיוטה
                  </Button>
                </div>
              ) : null}

              {readings.length > 0 ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {readings.slice(0, 5).map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 border-t border-border/40 pt-1">
                      <span>{r.reading_date}</span>
                      <span>
                        {r.previous_reading} → {r.current_reading} ({r.consumption})
                      </span>
                      <Badge variant={r.status === 'draft' ? 'warning' : 'default'}>{READING_STATUS[r.status]}</Badge>
                      {r.status === 'draft' ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => void confirm(r.id)}>
                          אשר לפני חיוב
                        </Button>
                      ) : null}
                      {r.status === 'confirmed' ? (
                        <Button type="button" size="sm" onClick={() => void charge(r.id)} data-testid="meter-charge-btn">
                          צור חיוב
                        </Button>
                      ) : null}
                      {r.status === 'charged' ? <Badge variant="success">חויב</Badge> : null}
                      {m.is_shared && r.status !== 'charged' ? (
                        <MeterSharedAllocationPanel
                          managerId={managerId}
                          propertyId={propertyId}
                          readingId={r.id}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
      {meters.length === 0 ? <p className="text-meta text-sm">אין מונים רשומים לנכס.</p> : null}
    </DetailSection>
    </div>
  );
}