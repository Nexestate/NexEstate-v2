import { CheckCircle2, FileSearch } from 'lucide-react';
import { useState } from 'react';
import type { AiLeaseExtractionFields, AiLeaseFieldDecisionState, AiLeaseFieldDiff } from '../../lib/aiLease/types';
import type { FieldReviewDecision, ReviewBlocker, ReviewGate } from '../../lib/aiLease/leaseImportReviewGate';
import type { WorkbenchFieldRow } from '../../lib/aiLease/leaseImportWorkbenchModel';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

type Props = {
  gate: ReviewGate;
  rows: WorkbenchFieldRow[];
  review: Partial<Record<string, FieldReviewDecision>>;
  reconcileItems?: AiLeaseFieldDiff[];
  onDecide: (key: string, decision: FieldReviewDecision | null) => void;
  onSaveField: (key: keyof AiLeaseExtractionFields, raw: string) => void;
  onReconcileDecision?: (field: string, d: AiLeaseFieldDecisionState) => void;
  onShowPage: (page: number) => void;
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
  onSaveField,
  onReconcileDecision,
  onShowPage,
}: Props) {
  const rowByKey = new Map(rows.map((r) => [r.key as string, r]));
  const confirm = (key: string, value: string) =>
    onDecide(key, { status: 'confirmed', value, decidedAt: Date.now() });
  const chooseValue = (key: string, value: string) => {
    onSaveField(key as keyof AiLeaseExtractionFields, value);
    confirm(key, value);
  };

  return (
    <section className="space-y-4" aria-label="מרכז בדיקת הנתונים" data-testid="lease-review-center">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="זוהו במסמך" value={gate.counts.identified} />
        <Stat label="דורשים החלטה" value={gate.counts.needsDecision} tone={gate.counts.needsDecision ? 'warn' : 'muted'} />
        <Stat label="חובה חסרים" value={gate.counts.missingRequired} tone={gate.counts.missingRequired ? 'bad' : 'muted'} />
        <Stat label="אושרו על ידך" value={gate.counts.approved} tone="ok" />
      </div>

      {gate.blockers.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/5 px-4 py-3 text-base">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
          כל הנתונים הנדרשים מוכנים. אפשר להמשיך לאישור.
        </p>
      ) : (
        <ol className="space-y-3">
          {gate.blockers.map((b, idx) => (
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
                  shownValue={rowByKey.get(b.key)?.displayValue ?? null}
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

      {gate.recommended.length > 0 ? (
        <details className="rounded-xl border border-border/80 px-4 py-3">
          <summary className="cursor-pointer text-base font-medium">
            מומלץ לבדוק ({gate.recommended.length}) <span className="text-sm text-muted-foreground">— לא חוסם המשך</span>
          </summary>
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

function Stat({ label, value, tone = 'muted' }: { label: string; value: number; tone?: 'muted' | 'warn' | 'bad' | 'ok' }) {
  return (
    <div
      className={cn(
        'rounded-xl border px-3 py-2',
        tone === 'warn' && 'border-warning/40 bg-warning/5',
        tone === 'bad' && 'border-destructive/40 bg-destructive/5',
        (tone === 'muted' || tone === 'ok') && 'border-border',
      )}
    >
      <p className="text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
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

function BlockerCard({
  index,
  blocker,
  shownValue,
  onConfirm,
  onChoose,
  onNotInContract,
  onShowPage,
}: {
  index: number;
  blocker: ReviewBlocker;
  shownValue: string | null;
  onConfirm: (value: string) => void;
  onChoose: (value: string) => void;
  onNotInContract: () => void;
  onShowPage: (page: number) => void;
}) {
  const [editing, setEditing] = useState(blocker.kind === 'missing');
  const [draft, setDraft] = useState('');
  const candidates =
    blocker.kind === 'conflict' && blocker.alternateValues.length
      ? [blocker.documentValue, ...blocker.alternateValues].filter((v): v is string => Boolean(v))
      : [];
  const value = shownValue && shownValue !== '—' ? shownValue : null;

  return (
    <div className="rounded-xl border border-warning/40 bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold text-foreground">
          <span className="me-1 text-muted-foreground">{index}.</span>
          {blocker.labelHe}
        </p>
        <SourceLine blocker={blocker} onShowPage={onShowPage} />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{blocker.reasonHe}</p>

      {candidates.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {candidates.map((c) => (
            <Button key={c} type="button" variant="outline" onClick={() => onChoose(c)}>
              {c}
            </Button>
          ))}
        </div>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {value ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
              <p className="text-xs text-muted-foreground">בחוזה</p>
              <p className="text-base font-medium">{value}</p>
            </div>
          ) : null}
          {blocker.systemValue ? (
            <div className="rounded-lg border border-border px-3 py-2">
              <p className="text-xs text-muted-foreground">במערכת</p>
              <p className="text-base font-medium">{blocker.systemValue}</p>
            </div>
          ) : null}
        </div>
      )}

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
        {!editing ? (
          <Button type="button" variant="outline" onClick={() => setEditing(true)}>
            הזנת ערך אחר
          </Button>
        ) : null}
        {blocker.allowNotInContract && !value ? (
          <Button type="button" variant="ghost" onClick={onNotInContract}>
            לא מופיע בחוזה
          </Button>
        ) : null}
      </div>

      {editing ? (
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
            placeholder={blocker.labelHe}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" disabled={!draft.trim()}>
            שמירה
          </Button>
        </form>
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
