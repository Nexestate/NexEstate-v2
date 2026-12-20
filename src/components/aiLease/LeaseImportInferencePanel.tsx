import { ChevronDown } from 'lucide-react';
import type { LeaseInferenceLine } from '../../lib/aiLease/leaseInferenceEngine';

export function LeaseImportInferencePanel({ lines }: { lines: LeaseInferenceLine[] }) {
  if (lines.length === 0) return null;
  const needsApproval = lines.filter((l) => l.requiresUserApproval).length;
  return (
    <details className="rounded-lg border border-border/80 p-2" data-testid="lease-import-inferences">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1">
        <span className="text-base font-semibold">חישובים והסקות</span>
        <span className="text-xs text-muted-foreground">
          {needsApproval > 0 ? `${needsApproval} דורשים אישור` : 'למידע בלבד'}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </summary>
      <ul className="mt-2 space-y-3 border-t border-border/60 pt-2 text-sm">
        {lines.map((line) => (
          <li key={line.id} className="rounded-lg border border-border/70 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">{line.labelHe}</span>
              <span className="text-foreground">{line.resultDisplay}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">נוסחה: {line.formulaHe}</p>
            {line.periodLabelHe ? <p className="text-xs text-muted-foreground">{line.periodLabelHe}</p> : null}
            <ul className="mt-2 space-y-0.5 text-xs">
              {line.inputs.map((inp) => (
                <li key={`${line.id}-${inp.labelHe}`}>
                  <span className="text-muted-foreground">{inp.labelHe}: </span>
                  {inp.value}
                  <span className="text-muted-foreground"> ({inp.source === 'document' ? 'מהחוזה' : inp.source === 'system' ? 'מהמערכת' : 'מחושב'})</span>
                </li>
              ))}
            </ul>
            {line.assumptionsHe ? (
              <p className="mt-2 text-xs text-warning">{line.assumptionsHe}</p>
            ) : null}
            {line.requiresUserApproval ? (
              <p className="mt-1 text-xs font-medium text-warning">נדרש אישור משתמש לפני שמירה סופית</p>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}