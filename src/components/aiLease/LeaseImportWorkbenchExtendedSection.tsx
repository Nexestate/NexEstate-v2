import { AI_LEASE_EXTENDED_FIELD_LABELS, type AiLeaseExtendedFieldKey } from '../../lib/aiLease';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { formatAiLeaseDisplayValue } from './formatAiLeaseValues';

export function LeaseImportWorkbenchExtendedSection({
  extraction,
  viewMode,
  onShowPage,
  forceClosed = false,
}: {
  extraction: NonNullable<AiLeaseQueueItem['extraction']>;
  viewMode: 'focus' | 'all' | 'advanced';
  onShowPage?: (page: number) => void;
  forceClosed?: boolean;
}) {
  if (viewMode === 'focus') return null;

  const keys = Object.keys(AI_LEASE_EXTENDED_FIELD_LABELS) as AiLeaseExtendedFieldKey[];
  const rows = keys
    .map((key) => {
      const field = extraction.fields[key];
      if (!field?.value) return null;
      return {
        key,
        label: AI_LEASE_EXTENDED_FIELD_LABELS[key],
        value: formatAiLeaseDisplayValue(field.value),
        page: field.source_page,
      };
    })
    .filter(Boolean) as Array<{ key: AiLeaseExtendedFieldKey; label: string; value: string; page?: number }>;

  if (rows.length === 0) return null;

  return (
    <details className="rounded-lg border border-border/80 p-2" open={!forceClosed && viewMode === 'advanced'}>
      <summary className="cursor-pointer text-base font-semibold">תנאים משפטיים ומידע מורחב ({rows.length})</summary>
      <ul className="mt-2 space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.key}>
            <p className="text-muted-foreground">{row.label}</p>
            <p className="font-medium">{row.value}</p>
            {row.page ? (
              <button
                type="button"
                className="text-xs text-primary underline"
                onClick={() => onShowPage?.(row.page!)}
              >
                במסמך — עמ׳ {row.page}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}