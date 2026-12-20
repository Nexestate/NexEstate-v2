import type { AiLeaseFieldDecisionState } from '../../lib/aiLease/types';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

export function LeaseImportFieldDecision({
  label,
  documentValue,
  systemValue,
  value,
  onChange,
}: {
  label: string;
  documentValue: string;
  systemValue: string;
  value: AiLeaseFieldDecisionState;
  onChange: (next: AiLeaseFieldDecisionState) => void;
}) {
  return (
    <div className="rounded-xl border border-border/80 bg-card p-3 text-sm">
      <p className="font-semibold text-foreground">{label}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-2">
          <p className="text-xs text-muted-foreground">בחוזה</p>
          <p className="font-medium">{documentValue || '—'}</p>
        </div>
        <div className="rounded-lg border border-border p-2">
          <p className="text-xs text-muted-foreground">במערכת</p>
          <p className="font-medium">{systemValue || '—'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            ['pending', 'נדרשת בחירה'],
            ['approved', 'השתמש בערך מהחוזה'],
            ['rejected', 'השאר את הערך הקיים במערכת'],
          ] as const
        ).map(([key, text]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={value === key ? 'default' : 'outline'}
            className={cn(value === key && 'ring-2 ring-primary/30')}
            onClick={() => onChange(key)}
          >
            {text}
          </Button>
        ))}
      </div>
    </div>
  );
}