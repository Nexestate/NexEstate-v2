import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import type { AiLeaseExistingLeaseSnapshot, AiLeaseExtractionFields } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { LEASE_IMPORT_FIELD_GROUPS } from '../../lib/aiLease/leaseImportFieldGroups';
import {
  buildLeaseImportReviewRows,
  filterReviewRows,
  sourceLabelHe,
  type ReviewFilter,
} from '../../lib/aiLease/leaseImportReviewModel';
import type { TenantHintKey } from '../../lib/aiLease/correctExtractedField';
import { inferTenantEntityKind, tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { LeasePdfViewer } from './LeasePdfViewer';

const FILTER_CHIPS: Array<{ id: ReviewFilter; label: string }> = [
  { id: 'needs_review', label: 'דורש בדיקה' },
  { id: 'conflicts', label: 'סתירות' },
  { id: 'missing', label: 'חסרים' },
  { id: 'extracted', label: 'זוהו' },
  { id: 'all', label: 'הכל' },
];

export function LeaseImportReviewStep({
  item,
  existingLease,
  selectedFile,
  pageCount,
  highlightPage,
  onPageChange,
  onOpenFullscreen,
  correctionDraft,
  setCorrectionDraft,
  onSaveField,
  tenantHintDraft,
  setTenantHintDraft,
  onSaveTenantHint,
  onReparseFromText,
  onRequestOcrRescan,
  showOcrRescanHint,
}: {
  item: AiLeaseQueueItem;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  selectedFile: File | null;
  pageCount: number;
  highlightPage: number;
  onPageChange: (page: number) => void;
  onOpenFullscreen: () => void;
  correctionDraft: Partial<Record<keyof AiLeaseExtractionFields, string>>;
  setCorrectionDraft: React.Dispatch<
    React.SetStateAction<Partial<Record<keyof AiLeaseExtractionFields, string>>>
  >;
  onSaveField: (key: keyof AiLeaseExtractionFields) => void;
  tenantHintDraft: Partial<Record<TenantHintKey, string>>;
  setTenantHintDraft: React.Dispatch<React.SetStateAction<Partial<Record<TenantHintKey, string>>>>;
  onSaveTenantHint: (key: TenantHintKey) => void;
  onReparseFromText?: () => void;
  onRequestOcrRescan?: () => void;
  showOcrRescanHint?: boolean;
}) {
  const [filter, setFilter] = useState<ReviewFilter>('needs_review');
  const extraction = item.extraction;

  const allRows = useMemo(() => {
    if (!extraction) return [];
    return buildLeaseImportReviewRows({ extraction, existingLease });
  }, [extraction, existingLease]);

  const filtered = useMemo(() => filterReviewRows(allRows, filter), [allRows, filter]);

  const rowsByGroup = useMemo(() => {
    return LEASE_IMPORT_FIELD_GROUPS.map((g) => ({
      ...g,
      rows: g.keys.map((k) => filtered.find((r) => r.key === k.key)).filter(Boolean),
    })).filter((g) => g.rows.length > 0 && g.id !== 'tenant');
  }, [filtered]);

  const openByDefault = (groupId: string, rows: typeof filtered) => {
    if (groupId === 'financial' || groupId === 'term') return true;
    return rows.some((r) => r.needsReview);
  };

  if (!extraction) return null;

  const kind = inferTenantEntityKind(extraction.tenant_hint);
  const tenantFields: Array<[TenantHintKey, string]> =
    kind === 'company'
      ? [
          ['display_name', 'שם החברה'],
          ['company_number', 'ח.פ.'],
          ['contact_name', 'איש קשר'],
          ['signatory_name', 'מורשה חתימה'],
          ['phone', 'טלפון'],
          ['email', 'דוא״ל'],
        ]
      : [
          ['display_name', 'שם השוכר'],
          ['id_number', 'ת.ז.'],
          ['phone', 'טלפון'],
          ['email', 'דוא״ל'],
        ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,42%)] lg:items-start">
      <div className="min-w-0 space-y-3">
        {showOcrRescanHint ? (
          <div className="flex flex-wrap items-start gap-2 rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">ייתכן שהטעות בקריאת המסמך (OCR)</p>
              <p className="text-muted-foreground">
                עיבוד מחדש של הטקסט השמור משפר את הפרסור בלבד. לתיקון טעויות בסריקה — הריצו סריקה מחדש.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onReparseFromText ? (
                <Button type="button" size="sm" variant="outline" onClick={onReparseFromText}>
                  עיבוד מחדש מהטקסט
                </Button>
              ) : null}
              {onRequestOcrRescan ? (
                <Button type="button" size="sm" onClick={onRequestOcrRescan}>
                  סריקה מחדש
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition',
                filter === chip.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:bg-muted',
              )}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <details open className="rounded-xl border border-border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
            פרטי השוכר
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {tenantFields.map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <div className="flex gap-2">
                  <input
                    className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3"
                    value={tenantHintDraft[key] ?? extraction.tenant_hint[key] ?? ''}
                    onChange={(e) => setTenantHintDraft((p) => ({ ...p, [key]: e.target.value }))}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => onSaveTenantHint(key)}>
                    שמור
                  </Button>
                </div>
              </label>
            ))}
          </div>
          {tenantCompanyNumberWarning(extraction.tenant_hint) ? (
            <p className="mt-2 text-xs text-warning">{tenantCompanyNumberWarning(extraction.tenant_hint)}</p>
          ) : null}
        </details>

        {rowsByGroup.map((group) => (
          <details
            key={group.id}
            open={openByDefault(group.id, group.rows as typeof filtered)}
            className="rounded-xl border border-border p-3"
          >
            <summary className="cursor-pointer font-medium">
              {group.titleHe}
              <span className="ms-2 text-xs font-normal text-muted-foreground">
                {(group.rows as typeof filtered).filter((r) => r.needsReview).length} לבדיקה
              </span>
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="pb-2 text-start font-medium">שדה</th>
                    <th className="pb-2 text-start font-medium">מהמסמך</th>
                    <th className="pb-2 text-start font-medium">במערכת</th>
                    <th className="pb-2 text-start font-medium">מקור</th>
                    <th className="pb-2 text-start font-medium">תיקון</th>
                  </tr>
                </thead>
                <tbody>
                  {(group.rows as typeof filtered).map((row) => (
                    <tr
                      key={row.key}
                      className={cn(
                        'border-b border-border/60 align-top',
                        row.conflict && 'bg-warning/5',
                        row.needsReview && !row.conflict && 'bg-muted/30',
                      )}
                    >
                      <td className="py-2 pe-2 font-medium">{row.labelHe}</td>
                      <td className="py-2 pe-2">
                        {row.documentValue}
                        {row.sourceSnippet ? (
                          <button
                            type="button"
                            className="mt-0.5 block text-xs text-primary underline"
                            onClick={() => row.sourcePage && onPageChange(row.sourcePage)}
                          >
                            מקור במסמך
                          </button>
                        ) : null}
                      </td>
                      <td className="py-2 pe-2 text-muted-foreground">{row.systemValue ?? '—'}</td>
                      <td className="py-2 pe-2 text-xs">{sourceLabelHe(row.source)}</td>
                      <td className="py-2">
                        <div className="flex gap-1">
                          <input
                            className="h-9 w-full min-w-[7rem] rounded-lg border border-border bg-background px-2 text-sm"
                            value={correctionDraft[row.key] ?? (row.documentValue === '—' ? '' : row.documentValue)}
                            onChange={(e) =>
                              setCorrectionDraft((p) => ({ ...p, [row.key]: e.target.value }))
                            }
                          />
                          <Button type="button" size="sm" variant="outline" onClick={() => onSaveField(row.key)}>
                            שמור
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}

        {filter === 'needs_review' && filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">אין שדות שדורשים בדיקה בפילטר הנוכחי.</p>
        ) : null}
      </div>

      <PdfStickyPanel
        file={selectedFile}
        item={item}
        page={highlightPage}
        pageCount={pageCount}
        onPageChange={onPageChange}
        onOpenFullscreen={onOpenFullscreen}
      />
    </div>
  );
}

function PdfStickyPanel({
  file,
  item,
  page,
  pageCount,
  onPageChange,
  onOpenFullscreen,
}: {
  file: File | null;
  item: AiLeaseQueueItem;
  page: number;
  pageCount: number;
  onPageChange: (p: number) => void;
  onOpenFullscreen: () => void;
}) {
  return (
    <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="mb-2 text-sm font-medium">המסמך המקורי</p>
        <LeasePdfViewer
          compact
          file={file}
          page={page}
          pageCount={pageCount}
          fallbackText={item.documentText}
          onPageChange={onPageChange}
          onOpenFullscreen={onOpenFullscreen}
        />
      </div>
    </div>
  );
}