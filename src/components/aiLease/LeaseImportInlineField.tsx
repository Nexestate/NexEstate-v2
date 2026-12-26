import { Check, Pencil, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { sourceLabelHe, type FieldValueSource } from '../../lib/aiLease/leaseImportReviewModel';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

export function LeaseImportInlineField({
  label,
  value,
  source,
  conflict,
  needsReview,
  onSave,
  onSourceClick,
  sourcePage,
  sourceSnippet,
  sourceClause,
  inferenceNote,
  compareSystem,
  compareDocument,
  retainedFrom,
  alternateValues,
  correctionHistory,
  reviewApproved,
  onRevokeApproval,
  onRestoreOriginal,
  options,
  placeholder,
}: {
  /** When set, editing is a choice between these values instead of free text. */
  options?: string[];
  placeholder?: string;
  label: string;
  value: string;
  source: FieldValueSource;
  conflict?: boolean;
  needsReview?: boolean;
  onSave: (next: string) => void;
  onSourceClick?: () => void;
  sourcePage?: number;
  sourceSnippet?: string;
  sourceClause?: string;
  inferenceNote?: string;
  compareSystem?: string | null;
  compareDocument?: string | null;
  retainedFrom?: 'prior_scan' | 'prior_parse';
  alternateValues?: string[];
  correctionHistory?: string[];
  reviewApproved?: boolean;
  onRevokeApproval?: () => void;
  onRestoreOriginal?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const showCompare =
    conflict && compareSystem && compareDocument && compareSystem !== compareDocument;

  return (
    <div
      data-testid="lease-import-inline-field"
      data-field-label={label}
      className={cn(
        'rounded-lg border border-transparent px-2 py-2 text-[15px] leading-snug',
        conflict && 'border-warning/40 bg-warning/5',
        needsReview && !conflict && 'bg-muted/40',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">
          {sourceLabelHe(source)}
          {retainedFrom === 'prior_scan' ? ' · נשמר מסריקה קודמת' : null}
          {retainedFrom === 'prior_parse' ? ' · נשמר מקריאה קודמת' : null}
          {inferenceNote ? ` · ${inferenceNote}` : null}
        </span>
      </div>
      {!editing ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">{value === '—' ? 'לא זוהה' : value}</span>
          {onSourceClick && sourcePage ? (
            <button
              type="button"
              className="text-xs text-primary underline"
              title={sourceSnippet}
              onClick={onSourceClick}
            >
              במסמך · עמוד {sourcePage}{sourceClause ? ` · סעיף ${sourceClause}` : ''}
            </button>
          ) : sourcePage ? (
            <span className="text-xs text-muted-foreground">עמוד {sourcePage}</span>
          ) : null}
          {reviewApproved ? (
            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs text-primary">אושר ידנית</span>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs"
            onClick={() => setEditing(true)}
          >
            <Pencil className="ms-1 h-3.5 w-3.5" />
            עריכה
          </Button>
          {onRevokeApproval ? (
            <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" onClick={onRevokeApproval}>
              ביטול אישור
            </Button>
          ) : null}
          {onRestoreOriginal ? (
            <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" onClick={onRestoreOriginal}>
              שחזור מהמסמך
            </Button>
          ) : null}
        </div>
      ) : options?.length ? (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
          {options.map((opt) => (
            <Button
              key={opt}
              type="button"
              size="sm"
              variant={opt === value ? 'default' : 'outline'}
              aria-pressed={opt === value}
              onClick={() => {
                onSave(opt);
                setEditing(false);
              }}
            >
              {opt}
            </Button>
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            ביטול
          </Button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            ref={inputRef}
            className="h-10 min-w-[12rem] flex-1 rounded-lg border border-border bg-background px-3 text-base"
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditing(false);
              if (e.key === 'Enter') {
                onSave(draft);
                setEditing(false);
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onSave(draft);
              setEditing(false);
            }}
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
      {correctionHistory?.length && !editing ? (
        <p className="mt-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
          תיקונים קודמים: {correctionHistory.slice(-3).join(' · ')}
        </p>
      ) : null}
      {alternateValues?.length && !editing ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2 text-sm">
          <span className="text-muted-foreground">קריאה אחרת של המסמך:</span>
          {alternateValues.map((alt) => (
            <Button key={alt} type="button" size="sm" variant="outline" className="h-8" onClick={() => onSave(alt)}>
              שימוש ב־{alt}
            </Button>
          ))}
        </div>
      ) : null}
      {showCompare ? (
        <div className="mt-2 grid gap-1 border-t border-border/60 pt-2 text-sm">
          <p>
            <span className="text-muted-foreground">במסמך: </span>
            {compareDocument}
          </p>
          <p>
            <span className="text-muted-foreground">במערכת: </span>
            {compareSystem}
          </p>
        </div>
      ) : null}
    </div>
  );
}