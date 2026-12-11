import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Card, CardContent } from '../ui/Card';

interface StatCardProps {
  label: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  color: string;
  to?: string;
  onClick?: () => void;
  /** When true, card is keyboard-focusable and shows interactive affordance. */
  interactive?: boolean;
  /** Highlight when filter / drill-down is active */
  active?: boolean;
  /** While data loads — avoids showing 0 */
  loading?: boolean;
}

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  color,
  to,
  onClick,
  interactive,
  active = false,
  loading = false,
}: StatCardProps) {
  const isInteractive = Boolean(to || onClick || interactive);
  const displayValue = loading ? '—' : value;
  const content = (
    <Card
      className={cn(
        'h-full min-h-[5.75rem] border-border/90 transition-all sm:min-h-[6.25rem]',
        active && 'border-primary/55 bg-primary/5 ring-1 ring-primary/35',
        isInteractive &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg hover:shadow-primary/15 focus-within:ring-2 focus-within:ring-primary/40',
      )}
    >
      <CardContent className="flex h-full items-center gap-3 py-4 max-[399px]:flex-col max-[399px]:items-start max-[399px]:gap-2 sm:gap-4 sm:py-5 lg:py-6">
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1 ring-white/10 max-[399px]:h-10 max-[399px]:w-10 max-[399px]:rounded-xl"
          style={{ backgroundColor: `${color}28`, color }}
        >
          <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'text-base font-bold tabular-nums leading-tight text-foreground sm:text-lg lg:text-xl',
              loading && 'text-muted-foreground',
            )}
            title={typeof displayValue === 'string' ? displayValue : String(displayValue)}
          >
            {displayValue}
          </div>
          <div className="text-meta mt-0.5 line-clamp-2 text-xs sm:text-sm">{label}</div>
          {subtitle ? <p className="mt-1 text-xs leading-snug text-muted-foreground">{subtitle}</p> : null}
          {active ? (
            <p className="mt-1 text-[10px] font-semibold text-primary">סינון פעיל</p>
          ) : isInteractive ? (
            <p className="mt-1 hidden text-[10px] font-medium text-primary/80 sm:block">לחץ לפרטים</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );

  if (to) {
    return (
      <Link to={to} className="block rounded-xl outline-none" aria-label={`${label}: ${value}`}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        className="block w-full rounded-xl text-start outline-none"
        onClick={onClick}
        aria-label={`${label}: ${value}`}
      >
        {content}
      </button>
    );
  }

  return content;
}

interface StatCardGridProps {
  children: React.ReactNode;
  className?: string;
}

/** @alias KpiGrid — shared responsive KPI layout */
export function StatCardGrid({ children, className }: StatCardGridProps) {
  return (
    <div
      className={cn(
        'grid min-w-0 auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:gap-4 [&>*]:h-full [&>*]:min-w-0',
        className,
      )}
    >
      {children}
    </div>
  );
}

export const KpiGrid = StatCardGrid;