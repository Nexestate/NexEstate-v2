import {
  LEASE_IMPORT_OPERATION_OPTIONS,
  type LeaseImportOperationKind,
} from '../../lib/aiLease/leaseImportOperationKind';
import { cn } from '../../lib/utils';

export function LeaseImportOperationPicker({
  value,
  onChange,
  hasExistingLease,
}: {
  value: LeaseImportOperationKind;
  onChange: (k: LeaseImportOperationKind) => void;
  hasExistingLease: boolean;
}) {
  return (
    <fieldset className="space-y-2 rounded-xl border border-border bg-card p-4" data-testid="lease-import-operation-kind">
      <legend className="px-1 text-base font-semibold">סוג הפעולה</legend>
      <p className="text-sm text-muted-foreground">
        {hasExistingLease
          ? 'זוהה חוזה/שיוך קיים — בחרו כיצד לפרש את המסמך מול התקופה הפעילה.'
          : 'אין חוזה פעיל מקושר — ייבוא כחוזה חדש או השלמה לפי בחירתכם.'}
      </p>
      <h3 className="sr-only">Lease import operation</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {LEASE_IMPORT_OPERATION_OPTIONS.map((opt) => (
          <li key={opt.id}>
            <button
              type="button"
              className={cn(
                'w-full rounded-lg border px-3 py-2 text-start text-sm transition-colors',
                value === opt.id
                  ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                  : 'border-border hover:bg-muted/40',
              )}
              onClick={() => onChange(opt.id)}
            >
              <span className="font-medium">{opt.labelHe}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{opt.descriptionHe}</span>
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}