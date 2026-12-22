import type { LucideIcon } from 'lucide-react';
import { Building2, ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ForwardLinkText } from '../ui/ForwardLinkText';
import { cn } from '../../lib/utils';

export type QuickAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  variant?: 'default' | 'outline';
};

export type PortfolioPropertyOption = {
  id: string;
  title: string;
};

type PortfolioMetric = {
  label: string;
  value: string;
  loading?: boolean;
  to?: string;
};

type BrokerDashboardHeroProps = {
  monthlyIncome: string;
  occupancyPercent: number;
  activeLeases: number;
  modeLabel: string;
  actions: QuickAction[];
  className?: string;
  portfolioLoading?: boolean;
  portfolioProperties: PortfolioPropertyOption[];
  selectedPropertyId: string;
  onSelectProperty: (propertyId: string) => void;
  portfolioHeadline: string;
  portfolioSubline?: string | null;
  workspaceHref?: string | null;
  secondaryMetrics?: PortfolioMetric[];
  incomeHref?: string;
  occupancyHref?: string;
  activeLeasesHref?: string;
  onAddManagedProperty?: () => void;
};

export function BrokerDashboardHero({
  monthlyIncome,
  occupancyPercent,
  activeLeases,
  modeLabel,
  actions,
  className,
  portfolioLoading = false,
  portfolioProperties,
  selectedPropertyId,
  onSelectProperty,
  portfolioHeadline,
  portfolioSubline,
  workspaceHref,
  secondaryMetrics = [],
  incomeHref,
  occupancyHref,
  activeLeasesHref,
  onAddManagedProperty,
}: BrokerDashboardHeroProps) {
  const showFilter = portfolioProperties.length > 1;
  const isEmptyPortfolio = !portfolioLoading && portfolioProperties.length === 0;

  return (
    <section
      className={cn(
        'dashboard-hero surface-bspace-card relative overflow-hidden rounded-3xl border border-primary/25 p-5 sm:p-7 lg:p-8',
        className,
      )}
    >
      <div className="pointer-events-none absolute -start-24 -top-24 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -end-16 bottom-0 h-40 w-40 rounded-full bg-success/15 blur-3xl" />

      <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 space-y-4">
          <p className="text-meta text-sm font-medium uppercase tracking-wide text-primary/90">סקירת תיק</p>

          {isEmptyPortfolio ? (
            <EmptyState
              icon={Building2}
              title="אין נכסים מנוהלים בתיק"
              description="הוסיפו נכס מנוהל כדי לראות תפוסה, הכנסה וחוזים פעילים במקום אחד."
              actionLabel="הוסף נכס מנוהל"
              onAction={onAddManagedProperty}
              className="border-0 bg-card/40 py-8"
            />
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <h2 className="min-w-0 text-xl font-bold leading-snug text-foreground sm:text-2xl">
                    {portfolioLoading ? 'טוען תיק…' : portfolioHeadline}
                  </h2>
                  {showFilter ? (
                    <select
                      className="h-10 min-w-0 max-w-full rounded-xl border border-border/80 bg-card/80 px-3 text-sm sm:min-w-[12rem]"
                      value={selectedPropertyId}
                      onChange={(e) => onSelectProperty(e.target.value)}
                      aria-label="סינון נכס בתיק"
                    >
                      <option value="">כל הנכסים</option>
                      {portfolioProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                {portfolioSubline && !portfolioLoading ? (
                  <p className="text-sm text-muted-foreground">{portfolioSubline}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-end gap-6">
                <MetricBlock
                  label={`הכנסה חוזית (${modeLabel})`}
                  value={portfolioLoading ? '—' : monthlyIncome}
                  loading={portfolioLoading}
                  to={incomeHref}
                />
                <div className="h-12 w-px bg-border/80 max-xl:hidden" aria-hidden />
                <MetricBlock
                  label="תפוסה"
                  value={portfolioLoading ? '—' : `${occupancyPercent}%`}
                  valueClassName="text-success"
                  loading={portfolioLoading}
                  to={occupancyHref}
                />
                <MetricBlock
                  label="חוזים פעילים"
                  value={portfolioLoading ? '—' : String(activeLeases)}
                  loading={portfolioLoading}
                  to={activeLeasesHref}
                />
              </div>

              {!portfolioLoading && secondaryMetrics.length > 0 ? (
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                  {secondaryMetrics.map((m) => {
                    const body = (
                      <>
                        <span className="font-medium text-foreground/90">
                          {m.loading ? '—' : m.value}
                        </span>{' '}
                        {m.label}
                      </>
                    );
                    return m.to ? (
                      <Link
                        key={m.label}
                        to={m.to}
                        className="tabular-nums hover:text-primary hover:underline"
                      >
                        {body}
                      </Link>
                    ) : (
                      <span key={m.label} className="tabular-nums">
                        {body}
                      </span>
                    );
                  })}
                </div>
              ) : null}

              <div className="h-2 max-w-md overflow-hidden rounded-full bg-muted/80">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-success to-primary transition-all duration-500"
                  style={{
                    width: portfolioLoading ? '0%' : `${Math.min(100, occupancyPercent)}%`,
                  }}
                />
              </div>

              {workspaceHref ? (
                <Link
                  to={workspaceHref}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  <ForwardLinkText>מעבר לסביבת העבודה של הנכס</ForwardLinkText>
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </Link>
              ) : null}
            </>
          )}
        </div>

        {!isEmptyPortfolio ? (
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
        ) : null}
      </div>
    </section>
  );
}

function MetricBlock({
  label,
  value,
  valueClassName,
  loading,
  to,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  loading?: boolean;
  to?: string;
}) {
  const content = (
    <>
      <p className="text-meta text-sm">{label}</p>
      <p
        className={cn(
          'text-value tabular-nums tracking-tight',
          loading && 'text-muted-foreground',
          valueClassName,
        )}
      >
        {value}
      </p>
    </>
  );
  if (!to) return <div>{content}</div>;
  return (
    <Link to={to} className="rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
      {content}
    </Link>
  );
}
