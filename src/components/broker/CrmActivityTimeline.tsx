import { Circle, History } from 'lucide-react';
import type { CrmActivityItem } from '../../lib/services/crmActivityService';

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('he-IL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type Props = {
  items: CrmActivityItem[];
  loading?: boolean;
};

export function CrmActivityTimeline({ items, loading }: Props) {
  if (loading) {
    return <p className="text-sm text-muted-foreground">טוען היסטוריית פעילות…</p>;
  }
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border/80 px-4 py-10 text-center">
        <History className="h-8 w-8 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">אין פעילות עדיין</p>
        <p className="text-meta max-w-sm text-xs">
          משימות, לידים והסכמים יופיעו כאן לאחר שיתבצעו במערכת.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-0 border-s border-border/80 ps-4">
      {items.map((item) => (
        <li key={item.id} className="relative pb-4 last:pb-0">
          <span className="absolute -start-[1.35rem] top-1.5 text-primary">
            <Circle className="h-2.5 w-2.5 fill-current" aria-hidden />
          </span>
          <p className="text-sm font-medium text-foreground">{item.title}</p>
          {item.detail ? <p className="text-meta mt-0.5 text-xs">{item.detail}</p> : null}
          <time className="mt-1 block text-[11px] text-muted-foreground" dateTime={item.at}>
            {formatWhen(item.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}