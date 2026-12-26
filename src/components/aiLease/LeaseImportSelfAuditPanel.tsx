import { ChevronDown } from 'lucide-react';
import {
  auditDecisionReviewKey,
  type LeaseImportAgreementAudit,
} from '../../lib/aiLease/leaseImportAgreementAudit';
import type { LeaseImportSelfAudit, SelfAuditItem } from '../../lib/aiLease/leaseImportSelfAudit';
import type { FieldReviewState } from '../../lib/aiLease/leaseImportReviewGate';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

function Section({
  title,
  items,
  tone,
}: {
  title: string;
  items: LeaseImportSelfAudit['verified'];
  tone: 'ok' | 'warn' | 'bad';
}) {
  if (items.length === 0) return null;
  return (
    <details className="rounded-lg border border-border/80 p-2" open={tone === 'bad'}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1">
        <span
          className={cn(
            'text-base font-semibold',
            tone === 'ok' && 'text-foreground',
            tone === 'warn' && 'text-warning',
            tone === 'bad' && 'text-destructive',
          )}
        >
          {title} ({items.length})
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </summary>
      <ul className="mt-2 space-y-2 border-t border-border/60 pt-2">
        {items.map((item) => (
          <li key={item.id} className="rounded-md bg-muted/30 px-2 py-1.5 text-sm">
            <DecisionRow item={item} tone={tone} fieldReview={undefined} onAcknowledge={undefined} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function DecisionRow({
  item,
  tone,
  fieldReview,
  onAcknowledge,
}: {
  item: SelfAuditItem;
  tone: 'ok' | 'warn' | 'bad';
  fieldReview?: FieldReviewState;
  onAcknowledge?: (auditId: string) => void;
}) {
  const ackKey = auditDecisionReviewKey(item.id);
  const acknowledged = fieldReview?.[ackKey]?.status === 'confirmed';
  return (
    <>
      <p className="font-medium text-foreground">{item.titleHe}</p>
      <p className="mt-0.5 text-muted-foreground">{item.bodyHe}</p>
      {item.sourcesHe?.length ? (
        <p className="mt-1 text-xs text-muted-foreground">{item.sourcesHe.join(' · ')}</p>
      ) : null}
      {tone === 'bad' && onAcknowledge ? (
        <Button
          type="button"
          size="sm"
          className="mt-2"
          variant={acknowledged ? 'outline' : 'default'}
          disabled={acknowledged}
          onClick={() => onAcknowledge(item.id)}
        >
          {acknowledged ? 'ההחלטה אושרה' : 'אישור החלטה מהותית'}
        </Button>
      ) : null}
    </>
  );
}

export function LeaseImportSelfAuditPanel({
  audit,
  fieldReview,
  onAcknowledgeDecision,
}: {
  audit: LeaseImportSelfAudit | LeaseImportAgreementAudit | null;
  fieldReview?: FieldReviewState;
  onAcknowledgeDecision?: (auditId: string) => void;
}) {
  if (!audit) return null;
  const engineNote = 'engineLabelHe' in audit ? audit.engineLabelHe : null;
  const total = audit.verified.length + audit.review.length + audit.decisions.length;
  if (total === 0 && !engineNote) return null;
  const blocking = 'hasBlockingMaterial' in audit ? audit.hasBlockingMaterial : audit.decisions.length > 0;

  return (
    <section className="space-y-2 rounded-xl border border-border p-3" data-testid="lease-import-self-audit">
      <h3 className="text-base font-semibold text-foreground">ביקורת עצמית · סיכום</h3>
      {engineNote ? <p className="text-sm text-muted-foreground">{engineNote}</p> : null}
      {blocking ? (
        <p className="text-sm text-warning">קיימות החלטות מהותיות פתוחות — לא ניתן לסמן «מוכן לשמירה» עד אישורן.</p>
      ) : (
        <p className="text-sm text-muted-foreground">אין סתירות מהותיות פתוחות.</p>
      )}
      <Section title="נבדקו ונמצאו עקביים" items={audit.verified} tone="ok" />
      <Section title="מומלץ לבדיקה (לא חוסם)" items={audit.review} tone="warn" />
      <details className="rounded-lg border border-destructive/40 p-2" open={audit.decisions.length > 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1">
          <span className="text-base font-semibold text-destructive">
            החלטות מהותיות ({audit.decisions.length})
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </summary>
        <ul className="mt-2 space-y-2 border-t border-border/60 pt-2">
          {audit.decisions.map((item) => (
            <li key={item.id} className="rounded-md bg-destructive/5 px-2 py-1.5 text-sm">
              <DecisionRow
                item={item}
                tone="bad"
                fieldReview={fieldReview}
                onAcknowledge={onAcknowledgeDecision}
              />
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}