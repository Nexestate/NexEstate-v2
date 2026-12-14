import {
  BadgeCheck,
  Building2,
  Calculator,
  Calendar,
  ChevronDown,
  Film,
  HardHat,
  Heart,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  Map,
  Menu,
  Moon,
  Plus,
  Scale,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { getDashboardPath } from '../../lib/roles';
import { cn } from '../../lib/utils';
import { useTheme } from '../../contexts/ThemeContext';
import { Logo } from '../layout/Logo';
import { Button } from '../ui/Button';

type DropdownId = 'sales' | 'solutions' | 'tools' | 'players';

interface NavChild {
  to: string;
  label: string;
  icon: typeof Calendar;
}

interface NavItem {
  to?: string;
  label: string;
  icon: typeof LayoutGrid;
  dropdown?: DropdownId;
  children?: NavChild[];
  /** Hide on intermediate desktop widths; still in mobile sheet */
  wideOnly?: boolean;
}

const SOLUTION_LINKS: NavChild[] = [
  { to: '/solutions/brokers', label: 'למתווכים', icon: Users },
  { to: '/solutions/agencies', label: 'למשרדי תיווך', icon: Building2 },
  { to: '/solutions/owners', label: 'לבעלי נכסים', icon: Building2 },
  { to: '/solutions/managers', label: 'למנהלי נכסים', icon: LayoutGrid },
  { to: '/solutions/buyers', label: 'לרוכשי נכסים', icon: Users },
];

const TOOLS_LINKS: NavChild[] = [
  { to: '/prices', label: 'מחירי שוק', icon: TrendingUp },
  { to: '/calculator', label: 'מחשבון תשואה', icon: Calculator },
  { to: '/deals', label: 'מפת עסקאות', icon: Map },
  { to: '/opportunities', label: 'הזדמנויות', icon: Target },
];

const NAV_LINKS: NavItem[] = [
  { to: '/market', label: 'שוק נכסים', icon: LayoutGrid },
  { to: '/reels', label: 'סרטוני נכסים', icon: Film },
  {
    label: 'המכירות',
    icon: Sparkles,
    dropdown: 'sales',
    children: [
      { to: '/auctions', label: 'מכירות קרובות', icon: Calendar },
      { to: '/deals?status=ended', label: 'מכירות שהסתיימו', icon: BadgeCheck },
      { to: '/players?type=sellers', label: 'רשימת המוכרים', icon: Users },
    ],
  },
  {
    label: 'פתרונות',
    icon: Building2,
    dropdown: 'solutions',
    children: SOLUTION_LINKS,
  },
  {
    label: 'מידע וכלים',
    icon: Calculator,
    dropdown: 'tools',
    children: TOOLS_LINKS,
  },
  {
    label: 'שחקני שוק',
    icon: Users,
    dropdown: 'players',
    wideOnly: true,
    children: [
      { to: '/players?type=receivers', label: 'כונסי נכסים', icon: Scale },
      { to: '/players?type=brokers', label: 'מתווכים', icon: Users },
      { to: '/players?type=developers', label: 'יזמים/קבלנים', icon: HardHat },
    ],
  },
];

function HeaderDropdown({
  id,
  label,
  icon: Icon,
  isOpen,
  onToggle,
  onClose,
  children,
  active,
  className,
}: {
  id: string;
  label: string;
  icon: typeof LayoutGrid;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: NavChild[];
  active: boolean;
  className?: string;
}) {
  const menuId = `${id}-menu`;
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowDown' && isOpen) {
        event.preventDefault();
        itemRefs.current[0]?.focus();
      }
    },
    [isOpen, onClose],
  );

  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    const idx = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key === 'ArrowDown' && idx >= 0) {
      event.preventDefault();
      itemRefs.current[Math.min(idx + 1, children.length - 1)]?.focus();
    }
    if (event.key === 'ArrowUp' && idx >= 0) {
      event.preventDefault();
      itemRefs.current[Math.max(idx - 1, 0)]?.focus();
    }
  };

  return (
    <li className={cn('relative', className)}>
      <button
        type="button"
        id={id}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={onToggle}
        onKeyDown={onKeyDown}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-[13px] font-semibold transition-colors lg:px-2.5 lg:text-sm',
          active || isOpen ? 'text-primary' : 'text-foreground/80 hover:text-foreground',
        )}
      >
        <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        <span>{label}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', isOpen && 'rotate-180')} aria-hidden />
      </button>
      {isOpen && (
        <>
          <button type="button" className="fixed inset-0 z-[105]" onClick={onClose} aria-label="סגור תפריט" tabIndex={-1} />
          <div
            id={menuId}
            role="menu"
            aria-labelledby={id}
            onKeyDown={onMenuKeyDown}
            className="nav-dropdown absolute start-0 top-full z-[110] mt-2 min-w-[240px] max-w-[min(90vw,280px)] overflow-hidden rounded-xl border border-primary/20 bg-card py-1.5 shadow-2xl"
          >
            {children.map((child, i) => {
              const ChildIcon = child.icon;
              return (
                <Link
                  key={child.to}
                  to={child.to}
                  role="menuitem"
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  onClick={onClose}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/5 hover:text-foreground focus-visible:bg-primary/10 focus-visible:outline-none"
                >
                  <ChildIcon className="h-4 w-4 shrink-0 text-primary/70" aria-hidden />
                  {child.label}
                </Link>
              );
            })}
          </div>
        </>
      )}
    </li>
  );
}

export function LandingHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownId | null>(null);
  const { theme, toggleTheme } = useTheme();
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const dropdownBaseId = useId();

  const favoritesHref = user?.role === 'buyer' ? '/buyer/favorites' : '/login';
  const dashboardHref = user ? getDashboardPath(user.role) : '/login';

  const isActive = (to: string) => {
    const base = to.split('?')[0];
    return pathname === base || pathname.startsWith(`${base}/`);
  };

  const dropdownActive = (children?: NavChild[]) =>
    children?.some((c) => isActive(c.to.split('?')[0])) ?? false;

  const closeDropdowns = () => setOpenDropdown(null);

  useEffect(() => {
    closeDropdowns();
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <header className="landing-public-header" dir="rtl">
      <div className="pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto grid h-14 max-w-[1400px] grid-cols-[minmax(0,auto)_minmax(0,1fr)_minmax(0,auto)] items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:h-16 lg:gap-4 lg:px-6">
          <Logo size="sm" showBeta={false} className="min-w-0 max-w-[10.5rem] sm:max-w-none" />

          <nav className="hidden min-w-0 items-center justify-center overflow-hidden lg:flex" aria-label="ניווט ראשי">
            <ul className="flex max-w-full items-center gap-0.5 xl:gap-1.5">
              {NAV_LINKS.map((item, index) => {
                const Icon = item.icon;
                if (item.children && item.dropdown) {
                  return (
                    <HeaderDropdown
                      key={item.label}
                      className={item.wideOnly ? 'hidden min-[1366px]:list-item' : undefined}
                      id={`${dropdownBaseId}-${index}`}
                      label={item.label}
                      icon={Icon}
                      isOpen={openDropdown === item.dropdown}
                      onToggle={() => setOpenDropdown((prev) => (prev === item.dropdown ? null : item.dropdown!))}
                      onClose={closeDropdowns}
                      children={item.children}
                      active={dropdownActive(item.children)}
                    />
                  );
                }
                const shortLabel =
                  item.label === 'שוק נכסים' ? 'שוק' : item.label === 'סרטוני נכסים' ? 'סרטונים' : item.label;
                return (
                  <li key={item.to} className="shrink-0">
                    <Link
                      to={item.to!}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-[13px] font-semibold transition-colors lg:px-2.5 lg:text-sm',
                        isActive(item.to!) ? 'text-primary' : 'text-foreground/80 hover:text-foreground',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                      <span className="hidden min-[1280px]:inline">{item.label}</span>
                      <span className="min-[1280px]:hidden">{shortLabel}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex min-w-0 shrink-0 items-center justify-end gap-1 border-s border-border/40 ps-2 sm:gap-2 sm:ps-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden items-center gap-1.5 rounded-lg border border-border/60 px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground md:inline-flex"
              aria-label="החלף ערכת נושא"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden lg:inline">מצב תצוגה</span>
            </button>
            <Link
              to={favoritesHref}
              className="hidden items-center gap-1.5 rounded-lg border border-border/60 px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground md:inline-flex"
            >
              <Heart className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden lg:inline">מועדפים</span>
            </Link>
            <Link to="/contact" className="hidden text-xs font-semibold text-primary hover:underline min-[1280px]:inline">
              צור קשר
            </Link>
            {!loading && user ? (
              <Link to={dashboardHref} className="hidden md:block">
                <Button size="sm" className="h-8 rounded-full px-3 text-xs shadow-lg shadow-primary/25 lg:h-9 lg:px-4 lg:text-sm">
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                  דשבורד
                </Button>
              </Link>
            ) : (
              <Link to="/login" className="hidden md:block">
                <Button size="sm" className="h-8 rounded-full px-3 text-xs shadow-lg shadow-primary/25 lg:h-9 lg:px-4 lg:text-sm">
                  <LogIn className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden xl:inline">התחברות</span>
                  <span className="xl:hidden">כניסה</span>
                </Button>
              </Link>
            )}
            <Link to="/register" className="hidden sm:block">
              <Button variant="success" size="sm" className="h-8 rounded-full px-3 text-xs shadow-lg shadow-success/25 lg:h-9 lg:px-4 lg:text-sm">
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden min-[1280px]:inline">פרסם מודעה</span>
                <span className="min-[1280px]:hidden">פרסם</span>
              </Button>
            </Link>
            <button
              type="button"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/60 lg:hidden"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-nav"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              <span className="sr-only">תפריט</span>
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="landing-mobile-nav"
            className="max-h-[min(75dvh,calc(100dvh-var(--landing-header-h,3.5rem)-env(safe-area-inset-top,0px)))] overflow-y-auto overscroll-contain border-t border-border/50 bg-[color-mix(in_oklab,var(--theme-shell)_92%,transparent)] px-4 py-4 backdrop-blur-xl lg:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="ניווט נייד">
              {NAV_LINKS.map((item) => {
                const Icon = item.icon;
                if (item.children) {
                  return (
                    <div key={item.label}>
                      <p className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" aria-hidden />
                        {item.label}
                      </p>
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <Link
                            key={child.to}
                            to={child.to}
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted/50"
                          >
                            <ChildIcon className="h-4 w-4 text-primary" aria-hidden />
                            {child.label}
                          </Link>
                        );
                      })}
                    </div>
                  );
                }
                return (
                  <Link
                    key={item.to}
                    to={item.to!}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted/50"
                  >
                    <Icon className="h-4 w-4 text-primary" aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
              <Link
                to="/contact"
                onClick={() => setMobileOpen(false)}
                className="mt-2 flex items-center gap-2 rounded-lg border border-primary/20 px-3 py-2.5 text-sm font-semibold text-primary"
              >
                צור קשר
              </Link>
            </nav>
            <div className="mt-4 flex flex-col gap-2">
              {!loading && user ? (
                <Link to={dashboardHref} onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-full">
                    <LayoutDashboard className="h-4 w-4" />
                    לדשבורד
                  </Button>
                </Link>
              ) : (
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-full">התחברות / הרשמה</Button>
                </Link>
              )}
              <Link to="/register" onClick={() => setMobileOpen(false)}>
                <Button variant="success" className="w-full rounded-full">
                  פרסם מודעה
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}