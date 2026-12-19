import { useMemo, useState } from 'react';
import { resolveRentCalculator } from '../../lib/aiLease/rentChange';
import { formatCurrency } from '../../lib/utils';

export function RentChangeCalculator({
  previousRent,
  areaSqm,
  monthsInTerm = 12,
  previousIncludesVat,
  onResolvedRent,
}: {
  previousRent: number;
  areaSqm?: number | null;
  monthsInTerm?: number;
  previousIncludesVat?: boolean | null;
  onResolvedRent?: (rent: number | null) => void;
}) {
  const [percent, setPercent] = useState('');
  const [newRent, setNewRent] = useState('');
  const [perSqm, setPerSqm] = useState('');

  const result = useMemo(
    () =>
      resolveRentCalculator({
        previousRent,
        previousAreaSqm: areaSqm,
        percent: percent ? Number(percent) : null,
        newRent: newRent ? Number(newRent) : null,
        newPerSqm: perSqm ? Number(perSqm) : null,
        newAreaSqm: areaSqm,
        monthsInTerm,
        previousBasis: previousIncludesVat ? 'gross' : 'net',
        newBasis: previousIncludesVat ? 'gross' : 'net',
      }),
    [areaSqm, monthsInTerm, newRent, percent, perSqm, previousIncludesVat, previousRent],
  );

  return (
    <div className="rounded-xl bg-muted/20 p-3 text-sm">
      <p className="font-medium">מחשבון חידוש / שינוי שכירות</p>
      <p className="text-muted-foreground">{result.summary.basisNoteHe}</p>
      {result.conflictHe ? <p className="mt-1 text-warning">{result.conflictHe}</p> : null}
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <label>
          אחוז שינוי
          <input
            className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
            value={percent}
            onChange={(e) => {
              setPercent(e.target.value);
              setNewRent('');
              setPerSqm('');
            }}
            inputMode="decimal"
          />
        </label>
        <label>
          שכירות חדשה
          <input
            className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
            value={newRent}
            onChange={(e) => {
              setNewRent(e.target.value);
              setPercent('');
              setPerSqm('');
            }}
            inputMode="decimal"
          />
        </label>
        <label>
          מחיר חדש למ״ר
          <input
            className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
            value={perSqm}
            onChange={(e) => {
              setPerSqm(e.target.value);
              setPercent('');
              setNewRent('');
            }}
            inputMode="decimal"
            disabled={!areaSqm}
          />
        </label>
      </div>
      <p className="mt-2">
        שכירות קודמת: {formatCurrency(result.summary.previousRent ?? previousRent)} · חדשה:{' '}
        {result.summary.newRent != null ? formatCurrency(result.summary.newRent) : '—'} · שינוי:{' '}
        {result.summary.percentChange != null ? `${result.summary.percentChange.toFixed(1)}%` : '—'}
      </p>
      <p>
        הפרש חודשי: {result.summary.monthlyDelta != null ? formatCurrency(result.summary.monthlyDelta) : '—'} · שנתי:{' '}
        {result.summary.annualDelta != null ? formatCurrency(result.summary.annualDelta) : '—'} · לתקופה:{' '}
        {result.summary.termDelta != null ? formatCurrency(result.summary.termDelta) : '—'}
      </p>
      {result.kindHe ? <p className="text-xs text-muted-foreground">{result.kindHe}</p> : null}
      {onResolvedRent ? (
        <button
          type="button"
          className="mt-2 text-primary underline"
          onClick={() => onResolvedRent(result.summary.newRent)}
        >
          שימוש בסכום לטיוטה
        </button>
      ) : null}
    </div>
  );
}
