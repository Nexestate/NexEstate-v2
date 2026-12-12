import {
  Activity,
  Building2,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FolderOpen,
  Home,
  ScrollText,
  Users,
  Wrench,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  isPropertySubNavActive,
  PROPERTY_MORE_SUBNAV,
  PROPERTY_PRIMARY_SUBNAV,
  propertySubNavUrl,
  type PropertySubNavSection,
} from '../../lib/propertyNav';
import { cn } from '../../lib/utils';
import { StickyWorkspaceNav } from '../ui/StickyWorkspaceNav';

const ICONS: Record<PropertySubNavSection, typeof Home> = {
  overview: Building2,
  units: Home,
  tenants: Users,
  leases: ScrollText,
  payments: CreditCard,
  documents: FolderOpen,
  maintenance: Wrench,
  activity: Activity,
  tasks: ClipboardList,
};

const LABELS: Record<PropertySubNavSection, string> = {
  overview: 'סקירה',
  units: 'יחידות',
  tenants: 'שוכרים',
  leases: 'חוזים',
  payments: 'תשלומים',
  documents: 'מסמכים',
  maintenance: 'תחזוקה',
  activity: 'פעילות',
  tasks: 'משימות',
};

interface PropertySubNavProps {
  propertyId: string;
  className?: string;
}

const tabClass = (active: boolean) =>
  cn(
    'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors sm:px-4',
    active
      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
  );

export function PropertySubNav({ propertyId, className }: PropertySubNavProps) {
  const { pathname, search } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setMoreOpen(false);
      moreButtonRef.current?.focus();
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);

  const moreActive = PROPERTY_MORE_SUBNAV.some((id) => {
    const to = propertySubNavUrl(id, propertyId);
    return isPropertySubNavActive(pathname, search, to, id === 'overview');
  });

  return (
    <div
      className={cn(
        'sticky top-0 z-30 -mx-4 border-b border-border/70 bg-workspace/95 px-4 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-workspace/88 sm:-mx-5 lg:-mx-8',
        className,
      )}
    >
      <div className="flex items-center gap-1.5">
        <StickyWorkspaceNav
          sticky={false}
          className="min-w-0 flex-1 py-0"
          ariaLabel="ניווט נכס"
          items={PROPERTY_PRIMARY_SUBNAV.map((id) => {
            const to = propertySubNavUrl(id, propertyId);
            return {
              type: 'link' as const,
              key: id,
              label: LABELS[id],
              to,
              icon: ICONS[id],
              resolveActive: (ctx: { pathname: string; search: string }) =>
                isPropertySubNavActive(ctx.pathname, ctx.search, to, id === 'overview'),
            };
          })}
        />

        <div className="relative shrink-0 rounded-2xl border border-border/80 bg-card/60 p-1" ref={moreRef}>
          <button
            ref={moreButtonRef}
            type="button"
            className={cn(tabClass(moreActive), 'gap-1')}
            data-active={moreActive ? 'true' : undefined}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((v) => !v)}
          >
            עוד
            <ChevronDown className={cn('h-4 w-4 transition-transform', moreOpen && 'rotate-180')} />
          </button>
          {moreOpen ? (
            <div
              role="menu"
              className="absolute end-0 top-full z-40 mt-1 min-w-[11rem] rounded-xl border border-border bg-card p-1 shadow-lg"
            >
              {PROPERTY_MORE_SUBNAV.map((id) => {
                const to = propertySubNavUrl(id, propertyId);
                const active = isPropertySubNavActive(pathname, search, to);
                return (
                  <Link
                    key={id}
                    role="menuitem"
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium',
                      active ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
                    )}
                    onClick={() => setMoreOpen(false)}
                  >
                    {LABELS[id]}
                  </Link>
                );
              })}
              <Link
                role="menuitem"
                to={`/broker/agreements?property=${propertyId}`}
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                onClick={() => setMoreOpen(false)}
              >
                הסכמי חתימה
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}