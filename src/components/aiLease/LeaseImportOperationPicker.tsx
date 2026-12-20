import {
  LEASE_IMPORT_OPERATION_OPTIONS,
  type LeaseImportOperationKind,
} from '../../lib/aiLease/leaseImportOperationKind';

const NEW_ONLY: LeaseImportOperationKind[] = ['new_lease'];
const WITH_LEASE: LeaseImportOperationKind[] = [
  'attach_original_agreement',
  'enrich_existing',
  'import_annex',
  'lease_extension',
  'terms_change',
];

export function LeaseImportOperationPicker({
  value,
  onChange,
  hasExistingLease,
}: {
  value: LeaseImportOperationKind;
  onChange: (k: LeaseImportOperationKind) => void;
  hasExistingLease: boolean;
}) {
  const ids = hasExistingLease ? WITH_LEASE : NEW_ONLY;
  const options = LEASE_IMPORT_OPERATION_OPTIONS.filter((o) => ids.includes(o.id));
  const active = options.find((o) => o.id === value) ?? options[0]!;

  return (
    <div className="rounded-xl border border-border bg-card p-3" data-testid="lease-import-operation-kind">
      <label className="block text-sm font-medium" htmlFor="lease-import-operation-select">
        סוג הפעולה
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        {hasExistingLease
          ? 'זוהה קשר אפשרי לחוזה קיים — בחרו כיצד לפרש את המסמך.'
          : 'לא זוהה חוזה פעיל מקושר — ייבוא כחוזה חדש.'}
      </p>
      {hasExistingLease ? (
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
      ) : (
        <p className="mt-2 text-sm font-medium">{active.labelHe}</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{active.descriptionHe}</p>
    </div>
  );
}