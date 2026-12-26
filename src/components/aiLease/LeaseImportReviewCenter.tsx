import { CheckCircle2, ChevronDown, FileSearch } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { AiLeaseFieldDecisionState, AiLeaseFieldDiff } from '../../lib/aiLease/types';
import {
  bulkApprovableRows,
  type FieldReviewDecision,
  type ReviewBlocker,
  type ReviewGate,
} from '../../lib/aiLease/leaseImportReviewGate';
import type { WorkbenchFieldRow } from '../../lib/aiLease/leaseImportWorkbenchModel';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { isLeaseDateKey } from '../../lib/aiLease/leaseImportDisplayFormat';

type Props = {
  gate: ReviewGate;
  rows: WorkbenchFieldRow[];
  review: Partial<Record<string, FieldReviewDecision>>;
  reconcileItems?: AiLeaseFieldDiff[];
  onDecide: (key: string, decision: FieldReviewDecision | null) => void;
  onDecideMany: (decisions: Record<string, FieldReviewDecision>) => void;
  onReconcileDecision?: (field: string, d: AiLeaseFieldDecisionState) => void;
  onShowPage: (page: number) => void;
  /** Shown inline when catalog unit must be chosen (no free-text). */
  unitPicker?: ReactNode;
};

const STATUS_LABEL_HE: Record<FieldReviewDecision['status'], string> = {
  confirmed: 'אושר',
  not_in_contract: 'לא מופיע בחוזה',
  not_relevant: 'לא רלוונטי',
};

export function LeaseImportReviewCenter({
  gate,
  rows,
  review,
  reconcileItems,
  onDecide,
  onDecideMany,
  onReconcileDecision,
  onShowPage,
  unitPicker,
}: Props) {
  const rowByKey = new Map(rows.map((r) => [r.key as string, r]));
  const bulkRows = bulkApprovableRows(gate.recommended);
  const [counterFilter, setCounterFilter] = useState<'identified' | 'needs' | 'missing' | 'approved' | null>(null);
  const confirm = (key: string, value: string) =>
    onDecide(key, { status: 'confirmed', value, decidedAt: Date.now() });
  const chooseValue = (key: string, value: string) => {
    confirm(key, value);
  };
  const visibleBlockers =
    counterFilter === 'missing'
      ? gate.blockers.filter((b) => b.kind === 'missing')
      : counterFilter === 'needs'
        ? gate.blockers
        : gate.blockers;

  return (
    <section className="space-y-4" aria-label="מרכז בדיקת הנתונים" data-testid="lease-review-center">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="זוהו במסמך" value={gate.counts.identified} active={counterFilter === 'identified'} onClick={() => setCounterFilter('identified')} />
        <Stat label="דורשים החלטה" value={gate.counts.needsDecision} tone={gate.counts.needsDecision ? 'warn' : 'muted'} active={counterFilter === 'needs'} onClick={() => setCounterFilter('needs')} />
        <Stat label="חובה חסרים" value={gate.counts.missingRequired} tone={gate.counts.missingRequired ? 'bad' : 'muted'} active={counterFilter === 'missing'} onClick={() => setCounterFilter('missing')} />
        <Stat label="אושרו על ידך" value={gate.counts.approved} tone="ok" active={counterFilter === 'approved'} onClick={() => setCounterFilter('approved')} />
      </div>
      <p className="text-xs text-muted-foreground">
        «זוהו במסמך» סופר שדות עם ערך מהחוזה. «דורשים החלטה» כולל חסרים, סתירות ואימות. «חובה חסרים» הוא תת-קבוצה של ההחלטות. «אושרו על ידך» יכול לחפוף לשדות שזוהו.
      </p>
      {counterFilter === 'identified' ? (
        <ul className="max-h-40 overflow-y-auto rounded-lg border border-border/70 text-sm">
          {rows.filter((row) => row.hasDocumentValue).map((row) => (
            <li key={row.key} className="border-b border-border/50 px-3 py-1.5 last:border-b-0">{row.labelHe}: {row.displayValue}</li>
          ))}
        </ul>
      ) : null}
      {counterFilter === 'approved' ? (
        <ul className="max-h-40 overflow-y-auto rounded-lg border border-border/70 text-sm">
          {gate.approvedKeys.map((key) => (
            <li key={key} className="border-b border-border/50 px-3 py-1.5 last:border-b-0">{rowByKey.get(key)?.labelHe ?? key}</li>
          ))}
        </ul>
      ) : null}

      {gate.blockers.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/5 px-4 py-3 text-base">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
          כל הנתונים הנדרשים מוכנים. אפשר להמשיך לאישור.
        </p>
      ) : (
        <ol className="space-y-2">
          {visibleBlockers.map((b, idx) => (
            <li key={b.key} id={`review-item-${b.key}`} className="scroll-mt-28">
              {b.kind === 'existing_lease' ? (
                <ExistingLeaseCard
                  index={idx + 1}
                  blocker={b}
                  item={reconcileItems?.find((it) => `existing:${it.field}` === b.key)}
                  onDecision={onReconcileDecision}
                />
              ) : (
                <BlockerCard
                  index={idx + 1}
                  blocker={b}
                  shownValue={rowByKey.get(b.key)?.displayValue ?? b.documentValue}
                  defaultOpen={idx === 0 || b.key === 'match.unit_id'}
                  unitPicker={b.key === 'match.unit_id' ? unitPicker : undefined}
                  onConfirm={(v) => confirm(b.key, v)}
                  onChoose={(v) => chooseValue(b.key, v)}
                  onNotInContract={() => onDecide(b.key, { status: 'not_in_contract', decidedAt: Date.now() })}
                  onShowPage={onShowPage}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      <p className="text-sm text-muted-foreground">
        מוצגים קודם חריגים וחוסרים. אפשר לפתוח סקירה מלאה של כל השדות שזוהו, בלי לאשר ערך קריטי שגוי אוטומטית.
      </p>

      {gate.recommended.length > 0 ? (
        <details className="rounded-xl border border-border/80 px-4 py-3">
          <summary className="cursor-pointer text-base font-medium">
            מומלץ לבדוק ({gate.recommended.length}) <span className="text-sm text-muted-foreground">— לא חוסם המשך</span>
          </summary>
          {bulkRows.length > 1 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm">
              <span className="flex-1 text-muted-foreground">
                {bulkRows.length} ערכים נקראו מהמסמך עם מיקום ברור וללא סתירה. מספרים מזהים, סכומים, תאריכים וערכים
                מחושבים אינם נכללים.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onDecideMany(
                    Object.fromEntries(
                      bulkRows.map((r) => [r.key, { status: 'confirmed', value: r.displayValue, decidedAt: Date.now() }]),
                    ),
                  )
                }
              >
                אישור {bulkRows.length} הערכים
              </Button>
            </div>
          ) : null}
          <ul className="mt-3 space-y-2">
            {gate.recommended.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
                <span>
                  <span className="text-muted-foreground">{r.labelHe}: </span>
                  {r.displayValue}
                </span>
                <span className="flex gap-2">
                  {r.sourcePage ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onShowPage(r.sourcePage!)}>
                      הצג במסמך · עמוד {r.sourcePage}
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" variant="outline" onClick={() => confirm(r.key, r.displayValue)}>
                    אישור
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {gate.approvedKeys.length > 0 ? (
        <details className="rounded-xl border border-border/80 px-4 py-3">
          <summary className="cursor-pointer text-base font-medium">נתונים שאושרו ({gate.approvedKeys.length})</summary>
          <ul className="mt-3 space-y-2">
            {gate.approvedKeys.map((key) => {
              const r = rowByKey.get(key);
              const d = review[key];
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
                  <span>
                    <span className="text-muted-foreground">{r?.labelHe ?? key}: </span>
                    {d?.status === 'confirmed' ? r?.displayValue : STATUS_LABEL_HE[d?.status ?? 'confirmed']}
                  </span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => onDecide(key, null)}>
                    פתיחה מחדש
                  </Button>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function Stat({
  label,
  value,
  tone = 'muted',
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone?: 'muted' | 'warn' | 'bad' | 'ok';
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-xl border px-3 py-2 text-start',
        tone === 'warn' && 'border-warning/40 bg-warning/5',
        tone === 'bad' && 'border-destructive/40 bg-destructive/5',
        (tone === 'muted' || tone === 'ok') && 'border-border',
        active && 'ring-2 ring-primary/40',
      )}
    >
      <p className="text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </button>
  );
}

function SourceLine({ blocker, onShowPage }: { blocker: ReviewBlocker; onShowPage: (page: number) => void }) {
  if (blocker.sourcePage) {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline"
        title={blocker.sourceSnippet}
        onClick={() => onShowPage(blocker.sourcePage!)}
      >
        <FileSearch className="h-4 w-4" aria-hidden />
        הצג במסמך · עמוד {blocker.sourcePage}
      </button>
    );
  }
  if (blocker.documentValue) return <span className="text-sm text-muted-foreground">אין מיקום מדויק במסמך</span>;
  return null;
}

const KIND_LABEL_HE: Record<Exclude<ReviewBlocker['kind'], 'existing_lease'>, string> = {
  missing: 'חסר',
  conflict: 'סתירה',
  confirm: 'לאימות',
};

function BlockerCard({
  index,
  blocker,
  shownValue,
  defaultOpen,
  onConfirm,
  onChoose,
  onNotInContract,
  onShowPage,
  unitPicker,
}: {
  index: number;
  blocker: ReviewBlocker;
  shownValue: string | null;
  defaultOpen: boolean;
  unitPicker?: ReactNode;
  onConfirm: (value: string) => void;
  onChoose: (value: string) => void;
  onNotInContract: () => void;
  onShowPage: (page: number) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(blocker.kind === 'missing' && blocker.key !== 'match.unit_id');
  const [draft, setDraft] = useState('');
  const candidates =
    blocker.kind === 'conflict' && blocker.alternateValues.length
      ? [blocker.documentValue, ...blocker.alternateValues].filter((v): v is string => Boolean(v))
      : [];
  const value = shownValue && shownValue !== '—' && !shownValue.startsWith('חסר') ? shownValue : null;
  const kindLabel = blocker.kind === 'existing_lease' ? null : KIND_LABEL_HE[blocker.kind];

  return (
    <div className="rounded-xl border border-warning/40 bg-card" data-testid="review-blocker-row">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-start"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown
            className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
            aria-hidden
          />
          <span className="shrink-0 text-sm text-muted-foreground">{index}.</span>
          <span className="shrink-0 text-[15px] font-semibold text-foreground">{blocker.labelHe}</span>
          {kindLabel ? (
            <span className="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-xs font-medium text-warning">
              {kindLabel}
            </span>
          ) : null}
          <span className="min-w-0 truncate text-[15px] text-foreground/90">{value ?? candidates.join(' / ')}</span>
        </button>
        <SourceLine blocker={blocker} onShowPage={onShowPage} />
        {!open && value && candidates.length === 0 ? (
          <Button type="button" size="sm" onClick={() => onConfirm(value)}>
            אישור הערך
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="border-t border-border/60 px-3 pb-3 pt-2">
          <p className="text-sm text-muted-foreground">{blocker.reasonHe}</p>

          {candidates.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {candidates.map((c) => (
                <Button key={c} type="button" variant="outline" onClick={() => onChoose(c)}>
                  {c}
                </Button>
              ))}
            </div>
          ) : blocker.systemValue ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {value ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <p className="text-xs text-muted-foreground">בחוזה</p>
                  <p className="text-base font-medium">{value}</p>
                </div>
              ) : null}
              <div className="rounded-lg border border-border px-3 py-2">
                <p className="text-xs text-muted-foreground">במערכת</p>
                <p className="text-base font-medium">{blocker.systemValue}</p>
              </div>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            {value && candidates.length === 0 ? (
              <Button type="button" onClick={() => onConfirm(value)}>
                אישור הערך
              </Button>
            ) : null}
            {blocker.systemValue && blocker.kind === 'conflict' ? (
              <Button type="button" variant="outline" onClick={() => onChoose(blocker.systemValue!)}>
                שימוש בערך מהמערכת
              </Button>
            ) : null}
            {blocker.key !== 'match.unit_id' && !editing ? (
              <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                {value ? 'תיקון הערך' : 'הזנת ערך'}
              </Button>
            ) : null}
            {blocker.allowNotInContract && !value ? (
              <Button type="button" variant="ghost" onClick={onNotInContract}>
                לא מופיע בחוזה
              </Button>
            ) : null}
          </div>

          {unitPicker ? <div className="mt-3" data-testid="review-unit-picker-inline">{unitPicker}</div> : null}
          {editing && !unitPicker ? (
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) onChoose(draft.trim());
              }}
            >
              <label className="sr-only" htmlFor={`review-input-${blocker.key}`}>
                {blocker.labelHe}
              </label>
              <input
                id={`review-input-${blocker.key}`}
                className="h-11 min-w-[12rem] flex-1 rounded-lg border border-border bg-background px-3 text-base"
                value={draft}
                placeholder={isLeaseDateKey(blocker.key) ? 'DD.MM.YYYY' : blocker.labelHe}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button type="submit" disabled={!draft.trim()}>
                שמירה
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ExistingLeaseCard({
  index,
  blocker,
  item,
  onDecision,
}: {
  index: number;
  blocker: ReviewBlocker;
  item?: AiLeaseFieldDiff;
  onDecision?: (field: string, d: AiLeaseFieldDecisionState) => void;
}) {
  return (
    <div className="rounded-xl border border-warning/40 bg-card p-4">
      <p className="text-base font-semibold text-foreground">
        <span className="me-1 text-muted-foreground">{index}.</span>
        {blocker.labelHe}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{blocker.reasonHe}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="text-xs text-muted-foreground">בחוזה שהועלה</p>
          <p className="text-base font-medium">{String(item?.extractedValue ?? '—')}</p>
        </div>
        <div className="rounded-lg border border-border px-3 py-2">
          <p className="text-xs text-muted-foreground">בחוזה הקיים במערכת</p>
          <p className="text-base font-medium">{String(item?.existingValue ?? '—')}</p>
        </div>
      </div>
      {item && onDecision ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" onClick={() => onDecision(item.field, 'approved')}>
            שימוש בערך מהחוזה שהועלה
          </Button>
          <Button type="button" variant="outline" onClick={() => onDecision(item.field, 'rejected')}>
            השארת הערך הקיים
          </Button>
        </div>
      ) : null}
    </div>
  );
}
