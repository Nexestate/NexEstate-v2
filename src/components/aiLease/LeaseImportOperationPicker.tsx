import {
  LEASE_IMPORT_OPERATION_OPTIONS,
  type LeaseImportOperationKind,
} from '../../lib/aiLease/leaseImportOperationKind';

export function LeaseImportOperationPicker({
  value,
  onChange,
  hasExistingLease,
  occupiedUnit,
}: {
  value: LeaseImportOperationKind;
  onChange: (k: LeaseImportOperationKind) => void;
  hasExistingLease: boolean;
  occupiedUnit?: boolean;
}) {
  const options = LEASE_IMPORT_OPERATION_OPTIONS;
  const active = options.find((o) => o.id === value) ?? options[0]!;

  return (
    <div className="rounded-xl border border-border bg-card p-3" data-testid="lease-import-operation-kind">
      <label className="block text-sm font-medium" htmlFor="lease-import-operation-select">
        סוג הפעולה
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        {occupiedUnit
          ? 'היחידה שנבחרה תפוסה או עם חוזה קיים. המערכת מציעה פעולה, והבחירה הסופית נשארת אצלכם.'
          : hasExistingLease
            ? 'זוהה קשר אפשרי לחוזה קיים — בחרו כיצד לפרש את המסמך.'
            : 'בחרו את סוג הפעולה. המערכת אינה מסווגת כל מסמך אוטומטית כחוזה חדש.'}
      </p>
      <select
        id="lease-import-operation-select"
        className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        value={active.id}
        onChange={(e) => onChange(e.target.value as LeaseImportOperationKind)}
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.labelHe}
          </option>
        ))}
      </select>
      <p className="mt-2 text-xs text-muted-foreground">{active.descriptionHe}</p>
    </div>
  );
}