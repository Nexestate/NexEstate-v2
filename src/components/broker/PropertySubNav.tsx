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
    'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors sm:h-11 sm:px-4',
    active
      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
  );

export function PropertySubNav({ propertyId, className }: PropertySubNavProps) {
  const { pathname, search } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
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
      <nav
        className="flex items-center gap-1"
        aria-label="ניווט נכס"
      >
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain rounded-2xl border border-border/80 bg-card/60 p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {PROPERTY_PRIMARY_SUBNAV.map((id) => {
            const to = propertySubNavUrl(id, propertyId);
            const Icon = ICONS[id];
            const active = isPropertySubNavActive(pathname, search, to, id === 'overview');
            return (
              <Link key={id} to={to} className={tabClass(active)} aria-current={active ? 'page' : undefined}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span>{LABELS[id]}</span>
              </Link>
            );
          })}
        </div>

        <div className="relative shrink-0" ref={moreRef}>
          <button
            type="button"
            className={cn(tabClass(moreActive), 'gap-1')}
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
                    className={cn(
                      'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium',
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
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                onClick={() => setMoreOpen(false)}
              >
                הסכמי חתימה
              </Link>
            </div>
          ) : null}
        </div>
      </nav>
    </div>
  );
}