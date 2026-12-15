import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PUBLIC_NAV_GROUPS, type PublicNavLink } from '../../config/publicNav';
import { useAuth } from '../../contexts/AuthContext';
import { getDashboardPath } from '../../lib/roles';
import { loginPathWithNext, resolvePublicSupportPath } from '../../lib/publicSupportNavigation';
import { cn } from '../../lib/utils';
import { useTheme } from '../../contexts/ThemeContext';
import { Logo } from '../layout/Logo';
import { Button } from '../ui/Button';

type DropdownId = (typeof PUBLIC_NAV_GROUPS)[number]['id'] | 'help';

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
  menuFooter,
}: {
  id: string;
  label: string;
  icon: typeof Menu;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: PublicNavLink[];
  active: boolean;
  className?: string;
  menuFooter?: React.ReactNode;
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
          <button
            type="button"
            className="fixed inset-0 z-[105] cursor-default bg-transparent"
            onClick={onClose}
            aria-label="סגור תפריט"
            tabIndex={-1}
          />
          <div
            id={menuId}
            role="menu"
            aria-labelledby={id}
            onKeyDown={onMenuKeyDown}
            className="nav-dropdown absolute start-0 top-[calc(100%+0.35rem)] z-[130] mt-0 min-w-[248px] max-w-[min(92vw,320px)] rounded-xl border border-primary/25 bg-card py-1.5 shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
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
            {menuFooter ? <div className="border-t border-border/60 px-2 py-2">{menuFooter}</div> : null}
          </div>
        </>
      )}
    </li>
  );
}

function ThemeToggleButton({ onDone }: { onDone?: () => void }) {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => {
        toggleTheme();
        onDone?.();
      }}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      מצב תצוגה ({theme === 'dark' ? 'כהה' : 'בהיר'})
    </button>
  );
}

export function LandingHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownId | null>(null);
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const dropdownBaseId = useId();

  const favoritesHref = user?.role === 'buyer' ? '/buyer/favorites' : '/login';
  const dashboardHref = user ? getDashboardPath(user.role) : '/login';
  const supportHref = user ? resolvePublicSupportPath(user) : loginPathWithNext('/broker/settings?tab=support');

  const isActive = (to: string) => {
    const base = to.split('?')[0];
    return pathname === base || pathname.startsWith(`${base}/`);
  };

  const dropdownActive = (children: PublicNavLink[]) =>
    children.some((c) => isActive(c.to.split('?')[0]));

  const closeDropdowns = () => setOpenDropdown(null);

  const helpLinks: PublicNavLink[] = [
    { to: '/contact', label: 'יצירת קשר', icon: PUBLIC_NAV_GROUPS[0]!.icon },
    { to: '/contact?intent=visitor-help', label: 'עזרה למבקרים', icon: PUBLIC_NAV_GROUPS[0]!.icon },
    {
      to: supportHref,
      label: user ? 'תמיכת משתמשים' : 'תמיכה (נדרשת התחברות)',
      icon: PUBLIC_NAV_GROUPS[0]!.icon,
    },
  ];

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

          <nav className="hidden min-w-0 items-center justify-center overflow-visible lg:flex" aria-label="ניווט ראשי">
            <ul className="relative z-[120] flex max-w-full items-center gap-0.5 overflow-visible xl:gap-1">
              {PUBLIC_NAV_GROUPS.map((group, index) => (
                <HeaderDropdown
                  key={group.id}
                  id={`${dropdownBaseId}-${index}`}
                  label={group.label}
                  icon={group.icon}
                  isOpen={openDropdown === group.id}
                  onToggle={() => setOpenDropdown((prev) => (prev === group.id ? null : group.id))}
                  onClose={closeDropdowns}
                  children={group.children}
                  active={dropdownActive(group.children)}
                />
              ))}
              <HeaderDropdown
                id={`${dropdownBaseId}-help`}
                label="עזרה"
                icon={PUBLIC_NAV_GROUPS[3]!.icon}
                isOpen={openDropdown === 'help'}
                onToggle={() => setOpenDropdown((prev) => (prev === 'help' ? null : 'help'))}
                onClose={closeDropdowns}
                children={helpLinks}
                active={pathname === '/contact'}
                menuFooter={<ThemeToggleButton onDone={closeDropdowns} />}
              />
            </ul>
          </nav>

          <div className="flex min-w-0 shrink-0 items-center justify-end gap-1 border-s border-border/40 ps-2 sm:gap-2 sm:ps-3">
            <Link
              to={favoritesHref}
              className="hidden items-center gap-1.5 rounded-lg border border-border/60 px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground md:inline-flex"
            >
              <Heart className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden lg:inline">מועדפים</span>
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
                <span className="hidden min-[1280px]:inline">פרסם נכס</span>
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
              {PUBLIC_NAV_GROUPS.map((group) => {
                const Icon = group.icon;
                return (
                  <div key={group.id}>
                    <p className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                      {group.label}
                    </p>
                    {group.children.map((child) => {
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
              })}
              <p className="mt-2 px-3 py-2 text-xs font-semibold text-muted-foreground">עזרה</p>
              {helpLinks.map((child) => (
                <Link
                  key={child.to + child.label}
                  to={child.to}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted/50"
                >
                  {child.label}
                </Link>
              ))}
              <ThemeToggleButton onDone={() => setMobileOpen(false)} />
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
                  פרסם נכס
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}