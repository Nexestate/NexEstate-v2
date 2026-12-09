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
}: StatCardProps) {
  const isInteractive = Boolean(to || onClick || interactive);
  const content = (
    <Card
      className={cn(
        'border-border/90 transition-all',
        isInteractive &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg hover:shadow-primary/15 focus-within:ring-2 focus-within:ring-primary/40',
      )}
    >
      <CardContent className="flex items-center gap-4 py-5 lg:py-6">
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1 ring-white/10"
          style={{ backgroundColor: `${color}28`, color }}
        >
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className="text-base font-bold tabular-nums leading-tight sm:text-xl lg:text-2xl"
            title={typeof value === 'string' ? value : String(value)}
          >
            {value}
          </div>
          <div className="text-meta mt-0.5">{label}</div>
          {subtitle ? <p className="mt-1 text-xs leading-snug text-muted-foreground">{subtitle}</p> : null}
          {isInteractive ? (
            <p className="mt-1 text-[10px] font-medium text-primary/80">לחץ לפרטים</p>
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

export function StatCardGrid({ children, className }: StatCardGridProps) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 xl:gap-4', className)}>
      {children}
    </div>
  );
}