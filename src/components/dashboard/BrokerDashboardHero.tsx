import type { LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

export type QuickAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  variant?: 'default' | 'outline';
};

type BrokerDashboardHeroProps = {
  monthlyIncome: string;
  occupancyPercent: number;
  activeLeases: number;
  modeLabel: string;
  actions: QuickAction[];
  className?: string;
};

export function BrokerDashboardHero({
  monthlyIncome,
  occupancyPercent,
  activeLeases,
  modeLabel,
  actions,
  className,
}: BrokerDashboardHeroProps) {
  return (
    <section
      className={cn(
        'dashboard-hero relative overflow-hidden rounded-3xl border border-primary/25 p-5 sm:p-7 lg:p-8',
        className,
      )}
    >
      <div className="pointer-events-none absolute -start-24 -top-24 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -end-16 bottom-0 h-40 w-40 rounded-full bg-success/15 blur-3xl" />

      <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="space-y-4">
          <p className="text-meta text-sm font-medium uppercase tracking-wide text-primary/90">סקירת תיק</p>
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <p className="text-meta text-sm">הכנסה חודשית ({modeLabel})</p>
              <p className="text-value tabular-nums tracking-tight">{monthlyIncome}</p>
            </div>
            <div className="h-12 w-px bg-border/80 max-xl:hidden" aria-hidden />
            <div>
              <p className="text-meta text-sm">תפוסה</p>
              <p className="text-3xl font-bold text-success tabular-nums">{occupancyPercent}%</p>
            </div>
            <div>
              <p className="text-meta text-sm">חוזים פעילים</p>
              <p className="text-3xl font-bold tabular-nums">{activeLeases}</p>
            </div>
          </div>
          <div className="h-2 max-w-md overflow-hidden rounded-full bg-muted/80">
            <div
              className="h-full rounded-full bg-gradient-to-l from-success to-primary transition-all duration-500"
              style={{ width: `${Math.min(100, occupancyPercent)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.id}
                type="button"
                size="sm"
                variant={action.variant ?? 'outline'}
                className="gap-2 border-border/80 bg-card/70 backdrop-blur-sm"
                onClick={action.onClick}
              >
                <Icon className="h-4 w-4" />
                {action.label}
              </Button>
            );
          })}
        </div>
      </div>
    </section>
  );
}