import { ChevronDown } from 'lucide-react';
import type { LeaseImportSelfAudit } from '../../lib/aiLease/leaseImportSelfAudit';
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
            <p className="font-medium text-foreground">{item.titleHe}</p>
            <p className="mt-0.5 text-muted-foreground">{item.bodyHe}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function LeaseImportSelfAuditPanel({ audit }: { audit: LeaseImportSelfAudit | null }) {
  if (!audit) return null;
  const total = audit.verified.length + audit.review.length + audit.decisions.length;
  if (total === 0) return null;

  return (
    <section className="space-y-2 rounded-xl border border-border p-3" data-testid="lease-import-self-audit">
      <h3 className="text-base font-semibold text-foreground">ביקורת עצמית · סיכום</h3>
      <p className="text-sm text-muted-foreground">
        בדיקות מתמטיות ולוגיות בלבד — ללא אישור אוטומטי על סתירות מהותיות.
      </p>
      <Section title="נבדקו ונמצאו עקביים" items={audit.verified} tone="ok" />
      <Section title="מומלץ לבדיקה (לא חוסם)" items={audit.review} tone="warn" />
      <Section title="החלטות מהותיות" items={audit.decisions} tone="bad" />
    </section>
  );
}