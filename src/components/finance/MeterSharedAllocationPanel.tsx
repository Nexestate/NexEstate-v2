import { useCallback, useEffect, useState } from 'react';
import {
  computeMeterShares,
  validateShareTotal,
  type MeterAllocationMethod,
  type UnitAllocationRow,
} from '../../lib/finance/meterAllocation';
import { financeErrorMessage } from '../../lib/finance/ledger';
import {
  fetchPropertyMeterAllocationTargets,
  fetchMeterReadingAllocations,
  saveMeterReadingAllocations,
} from '../../lib/services/financeLedgerService';
import { Button } from '../ui/Button';
import { FINANCE_FIELD_CLASS } from './financeFieldClass';

type Props = {
  managerId: string;
  propertyId: string;
  readingId: string;
  disabled?: boolean;
};

const METHOD_LABELS: Record<MeterAllocationMethod, string> = {
  percent_manual: 'אחוזים ידניים',
  equal: 'חלוקה שווה',
  by_area: 'לפי שטח (מ״ר)',
};

export function MeterSharedAllocationPanel({ managerId, propertyId, readingId, disabled }: Props) {
  const [method, setMethod] = useState<MeterAllocationMethod>('percent_manual');
  const [rows, setRows] = useState<UnitAllocationRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const targets = await fetchPropertyMeterAllocationTargets(propertyId);
      const existing = await fetchMeterReadingAllocations(readingId);
      if (existing.length > 0) {
        setRows(
          existing.map((e) => ({
            unitId: e.unit_id ?? '',
            tenantId: e.tenant_id,
            leaseId: e.lease_id,
            unitNumber: e.unit_number,
            areaSqm: e.area_sqm,
            sharePercent: e.share_percent,
          })),
        );
      } else {
        setRows(targets.map((t) => ({ ...t, sharePercent: 0 })));
      }
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  }, [propertyId, readingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyMethod = () => {
    setError(null);
    try {
      const manual = Object.fromEntries(rows.map((r) => [r.unitId, r.sharePercent]));
      const next = computeMeterShares(
        method,
        rows.map(({ sharePercent: _s, ...r }) => r),
        method === 'percent_manual' ? manual : undefined,
      );
      const v = validateShareTotal(next);
      if (v && method !== 'percent_manual') {
        setError(v);
        return;
      }
      setRows(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : financeErrorMessage(e));
    }
  };

  const save = async () => {
    const v = validateShareTotal(rows);
    if (v) {
      setError(v);
      return;
    }
    setError(null);
    try {
      await saveMeterReadingAllocations(
        managerId,
        readingId,
        rows.map((r) => ({
          tenantId: r.tenantId,
          leaseId: r.leaseId,
          unitId: r.unitId,
          sharePercent: r.sharePercent,
        })),
      );
      setSaved(true);
    } catch (e) {
      setError(financeErrorMessage(e));
    }
  };

  if (rows.length === 0) return <p className="text-meta text-xs">אין יחידות פעילות לחלוקה בנכס.</p>;

  return (
    <div className="mt-2 rounded-lg border border-dashed border-border/80 p-2" data-testid="meter-shared-allocation">
      <p className="text-meta mb-2 text-xs">חלוקת מונה משותף — חובה 100% לפני חיוב.</p>
      <div className="mb-2 flex flex-wrap gap-2">
        <select className={FINANCE_FIELD_CLASS} value={method} onChange={(e) => setMethod(e.target.value as MeterAllocationMethod)}>
          {(Object.keys(METHOD_LABELS) as MeterAllocationMethod[]).map((k) => (
            <option key={k} value={k}>
              {METHOD_LABELS[k]}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" variant="outline" onClick={applyMethod} disabled={disabled}>
          חשב חלוקה
        </Button>
        <Button type="button" size="sm" onClick={() => void save()} disabled={disabled}>
          שמור הקצאות
        </Button>
        {saved ? <span className="text-xs text-success">נשמר</span> : null}
      </div>
      <ul className="space-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.unitId} className="flex flex-wrap items-center gap-2">
            <span>
              יח׳ {r.unitNumber}
              {r.areaSqm != null ? ` · ${r.areaSqm} מ״ר` : ''}
            </span>
            <input
              className={FINANCE_FIELD_CLASS + ' max-w-24'}
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={r.sharePercent}
              disabled={method !== 'percent_manual' || disabled}
              onChange={(e) =>
                setRows((prev) => prev.map((x) => (x.unitId === r.unitId ? { ...x, sharePercent: Number(e.target.value) } : x)))
              }
              aria-label={`אחוז ${r.unitNumber}`}
            />
            <span>%</span>
          </li>
        ))}
      </ul>
      <p className="text-meta mt-1 text-xs">סכום: {rows.reduce((s, r) => s + r.sharePercent, 0).toFixed(2)}%</p>
      {error ? <p className="text-destructive mt-1 text-xs">{error}</p> : null}
    </div>
  );
}