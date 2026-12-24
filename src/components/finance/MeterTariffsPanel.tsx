import { useCallback, useEffect, useState } from 'react';
import { financeErrorMessage } from '../../lib/finance/ledger';
import { fetchMeterTariffs, setMeterTariff, type MeterTariff } from '../../lib/services/financeLedgerService';
import { Button } from '../ui/Button';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';
import { isFinanceLedgerEnabled } from '../../lib/productCapabilities';

type Props = { managerId: string; meterId: string };

export function MeterTariffsPanel({ managerId, meterId }: Props) {
  const writesEnabled = isFinanceLedgerEnabled();
  const [tariffs, setTariffs] = useState<MeterTariff[]>([]);
  const [from, setFrom] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTariffs(await fetchMeterTariffs(meterId));
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  }, [meterId]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!from || !(Number(rate) >= 0)) return;
    setError(null);
    try {
      await setMeterTariff({ managerId, meterId, effectiveFrom: from, tariffPerUnit: Number(rate) });
      setFrom('');
      setRate('');
      await load();
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  return (
    <div className="mt-2 text-xs" data-testid="meter-tariffs-panel">
      <p className="text-meta mb-1">תעריפים היסטוריים (תאריך תחולה)</p>
      {writesEnabled ? (
      <div className="flex flex-wrap gap-2">
        <input type="date" className={FINANCE_FIELD_CLASS} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="תחולה מ-" />
        <input className={FINANCE_FIELD_CLASS + ' max-w-28'} placeholder="תעריף" value={rate} onChange={(e) => setRate(e.target.value)} />
        <Button type="button" size="sm" variant="outline" onClick={() => void add()}>
          הוסף תעריף
        </Button>
      </div>
      ) : null}
      <ul className="mt-1 space-y-0.5">
        {tariffs.map((t) => (
          <li key={t.id}>
            {t.effective_from}: {t.tariff_per_unit} ליחידה
          </li>
        ))}
      </ul>
      {error ? <p className="text-destructive">{error}</p> : null}
    </div>
  );
}