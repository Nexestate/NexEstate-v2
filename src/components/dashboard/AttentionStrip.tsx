import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

export type AttentionStripItem = {
  id: string;
  title: string;
  to: string;
  tone?: 'warning' | 'primary';
};

type AttentionStripProps = {
  items: AttentionStripItem[];
  className?: string;
};

export function AttentionStrip({ items, className }: AttentionStripProps) {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning/8 p-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
      role="region"
      aria-label="פריטים לטיפול"
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-warning">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        <span>דורש טיפול</span>
      </div>
      <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <Link
            key={item.id}
            to={item.to}
            className={cn(
              'inline-flex shrink-0 items-center rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
              item.tone === 'primary'
                ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
                : 'border-warning/40 bg-card/80 hover:border-warning/60',
            )}
          >
            {item.title}
          </Link>
        ))}
      </div>
    </div>
  );
}