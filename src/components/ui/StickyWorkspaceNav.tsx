import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';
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
    'inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/70 focus-visible:ring-offset-1 focus-visible:ring-offset-background sm:h-11 sm:px-4',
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

function isLinkActive(item: WorkspaceNavLinkItem, pathname: string, search: string): boolean {
  if (item.resolveActive) return item.resolveActive({ pathname, search });
  const path = item.to.split('?')[0];
  return Boolean(matchPath({ path, end: item.end ?? false }, pathname));
}

export function StickyWorkspaceNav({
  items,
  ariaLabel,
  className,
  sticky = true,
  stickyTier = 0,
  variant = 'page',
}: StickyWorkspaceNavProps) {
  const { pathname, search } = useLocation();
  const scrollerRef = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setEdges({ start: pos > 2, end: max - pos > 2 });
  }, []);

  const activeKey = items.find((item) =>
    item.type === 'link' ? isLinkActive(item, pathname, search) : item.active,
  )?.key;

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[aria-current]');
    if (active && el.scrollWidth > el.clientWidth) {
      const elBox = el.getBoundingClientRect();
      const box = active.getBoundingClientRect();
      if (box.left < elBox.left || box.right > elBox.right) {
        el.scrollBy({ left: box.left + box.width / 2 - (elBox.left + elBox.width / 2), behavior: 'auto' });
      }
    }
    updateEdges();
  }, [activeKey, items.length, updateEdges]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateEdges]);

  const scrollToward = (edge: 'start' | 'end') => {
    const el = scrollerRef.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    const amount = el.clientWidth * 0.7;
    const towardEnd = edge === 'end';
    el.scrollBy({ left: (towardEnd !== rtl ? 1 : -1) * amount, behavior: 'smooth' });
  };

  return (
    <div
      className={cn(
        sticky && STICKY_TIER_CLASS[variant][stickyTier],
        !sticky && 'py-1',
        className,
      )}
    >
      <div className="relative">
        <nav
          ref={scrollerRef}
          onScroll={updateEdges}
          className="flex gap-1 overflow-x-auto overscroll-x-contain scroll-px-10 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label={ariaLabel}
        >
          <div className="flex w-max min-w-full shrink-0 gap-1 rounded-2xl border border-border/80 bg-card/60 p-1 sm:min-w-0">
            {items.map((item) => {
              if (item.type === 'link') {
                const Icon = item.icon;
                const active = isLinkActive(item, pathname, search);
                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={tabClass(active)}
                  >
                    {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
                    {item.label}
                  </Link>
                );
              }
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  aria-current={item.active ? 'true' : undefined}
                  className={tabClass(Boolean(item.active))}
                >
                  {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
                  {item.label}
                  {item.count !== undefined ? (
                    <span
                      className={cn(
                        'ms-1 rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums',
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
        {edges.start ? <ScrollEdge edge="start" tone={variant} onClick={() => scrollToward('start')} /> : null}
        {edges.end ? <ScrollEdge edge="end" tone={variant} onClick={() => scrollToward('end')} /> : null}
      </div>
    </div>
  );
}

function ScrollEdge({
  edge,
  tone,
  onClick,
}: {
  edge: 'start' | 'end';
  tone: 'page' | 'embedded';
  onClick: () => void;
}) {
  const Icon = edge === 'start' ? ChevronRight : ChevronLeft;
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-y-0 flex w-12 items-center to-transparent',
        tone === 'embedded' ? 'from-detail-panel via-detail-panel/80' : 'from-workspace via-workspace/80',
        edge === 'start'
          ? 'start-0 justify-start rtl:bg-gradient-to-l ltr:bg-gradient-to-r'
          : 'end-0 justify-end rtl:bg-gradient-to-r ltr:bg-gradient-to-l',
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onClick}
        className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full border border-border/80 bg-card text-muted-foreground shadow-sm hover:text-foreground"
      >
        <Icon className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />
      </button>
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
        <span key={`${item.label}-${i}`} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
          {i > 0 ? <span className="text-muted-foreground/60">/</span> : null}
          {item.to ? (
            <Link to={item.to} className="text-link min-w-0 wrap-anywhere hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="min-w-0 font-medium text-foreground wrap-anywhere">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}