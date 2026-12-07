import type { LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';

export type WorkspaceNavLinkItem = {
  type: 'link';
  key: string;
  label: string;
  to: string;
  icon?: LucideIcon;
  end?: boolean;
  resolveActive?: (ctx: { pathname: string; search: string }) => boolean;
};

export type WorkspaceNavButtonItem = {
  type: 'button';
  key: string;
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  active?: boolean;
  count?: number;
};

export type WorkspaceNavItem = WorkspaceNavLinkItem | WorkspaceNavButtonItem;

type StickyWorkspaceNavProps = {
  items: WorkspaceNavItem[];
  ariaLabel: string;
  className?: string;
  sticky?: boolean;
  /** 0 = primary row (top of main scroll); 1 = nested row below tier 0 */
  stickyTier?: 0 | 1;
  variant?: 'page' | 'embedded';
};

const tabClass = (active: boolean) =>
  cn(
    'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors sm:h-11 sm:px-4',
    active
      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
  );

const STICKY_TIER_CLASS: Record<'page' | 'embedded', Record<0 | 1, string>> = {
  page: {
    0: 'sticky top-0 z-30 -mx-4 border-b border-border/70 bg-workspace/95 px-4 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-workspace/88 sm:-mx-5 lg:-mx-8',
    1: 'sticky z-[29] -mx-4 border-b border-border/60 bg-workspace/96 px-4 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-workspace/90 sm:-mx-5 lg:-mx-8 top-[var(--workspace-sticky-nav-tier-1-top,3.25rem)]',
  },
  embedded: {
    0: 'sticky top-0 z-20 -mx-6 border-b border-border/70 bg-detail-panel/95 px-6 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-detail-panel/90',
    1: 'sticky z-[19] -mx-6 border-b border-border/60 bg-detail-panel/96 px-6 py-2 backdrop-blur-md top-[var(--workspace-sticky-nav-tier-1-top,3.25rem)]',
  },
};

export function StickyWorkspaceNav({
  items,
  ariaLabel,
  className,
  sticky = true,
  stickyTier = 0,
  variant = 'page',
}: StickyWorkspaceNavProps) {
  const { pathname, search } = useLocation();

  return (
    <div
      className={cn(
        sticky && STICKY_TIER_CLASS[variant][stickyTier],
        !sticky && 'py-1',
        className,
      )}
    >
      <nav
        className="flex gap-1 overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label={ariaLabel}
      >
        <div className="flex min-w-full gap-1 rounded-2xl border border-border/80 bg-card/60 p-1 sm:min-w-0">
          {items.map((item) => {
            if (item.type === 'link') {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.key}
                  to={item.to}
                  end={item.end}
                  className={({ isActive: routerActive }) => {
                    const active = item.resolveActive
                      ? item.resolveActive({ pathname, search })
                      : routerActive;
                    return tabClass(active);
                  }}
                >
                  {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                  {item.label}
                </NavLink>
              );
            }
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={tabClass(Boolean(item.active))}
              >
                {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                {item.label}
                {item.count !== undefined ? (
                  <span
                    className={cn(
                      'ms-1 rounded-full px-1.5 py-0.5 text-xs font-bold',
                      item.active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-primary/15 text-primary',
                    )}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Groups tier-0 + tier-1 sticky bars so offsets stay consistent. */
export function WorkspaceStickyNavStack({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('workspace-sticky-nav-stack', className)}>{children}</div>;
}

export function WorkspaceBreadcrumb({
  items,
  className,
}: {
  items: { label: string; to?: string }[];
  className?: string;
}) {
  return (
    <nav aria-label="פירורי לחם" className={cn('text-meta flex flex-wrap items-center gap-1.5 text-sm', className)}>
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="inline-flex items-center gap-1.5">
          {i > 0 ? <span className="text-muted-foreground/60">/</span> : null}
          {item.to ? (
            <Link to={item.to} className="text-link hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="font-medium text-foreground">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}