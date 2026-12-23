import {
  ChevronLeft,
  Eye,
  ChevronDown,
  ChevronUp,
  GripVertical,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Pin,
  Plus,
  Shield,
  LayoutDashboard,
  Building2,
  Home,
  Briefcase,
  User,
  FolderOpen,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNavPreferences } from '../../contexts/NavPreferencesContext';
import { useQuickAdd, type QuickAddType } from '../../contexts/QuickAddContext';
import type { ManagedPropertySidebarItem } from '../../lib/services/brokerStatsService';
import { canAccessAiLeaseImport, ROLE_LABELS } from '../../lib/roles';
import { cn, getInitials } from '../../lib/utils';
import { isBrokerGlobalNavActive } from '../../lib/brokerGlobalNav';
import { isVideoStudioProductEnabled } from '../../lib/productCapabilities';
import {
  applyAllowedPaths,
  moveInList,
  orderByPreference,
  orderSections,
  shiftInList,
  toggleCollapsedSection,
  togglePinned,
} from '../../lib/navPreferences';
import type { NavItem, NavSection, PermissionLevel, UserRole } from '../../types';
import type { LucideIcon } from 'lucide-react';

const SECTION_ICONS: Record<string, LucideIcon> = {
  ראשי: LayoutDashboard,
  'ניהול נדל"ן': Building2,
  'שיווק ותיווך': Home,
  'ניהול עסקי': Briefcase,
  חשבון: User,
};
import { Button } from '../ui/Button';
import { Logo } from './Logo';
import { SidebarUserMenu } from './SidebarUserMenu';
import {
  PropertySidebarPropertyTree,
  usePropertySidebarExpansion,
} from './PropertySidebarPropertyTree';

interface SidebarProps {
  sections: NavSection[];
  managedProperties?: ManagedPropertySidebarItem[];
  managedPropertiesLoading?: boolean;
  sharedProperties?: Array<{
    id: string;
    title: string;
    permissionLevel: PermissionLevel;
  }>;
  onClose?: () => void;
}

const PERMISSION_ICONS: Record<PermissionLevel, typeof Eye> = {
  view: Eye,
  edit: Pencil,
  admin: Shield,
};

const PERMISSION_LABELS: Record<PermissionLevel, string> = {
  view: 'צפייה',
  edit: 'עריכה',
  admin: 'מנהל',
};

function itemVisible(item: NavItem, role?: UserRole | null): boolean {
  if (item.adminOnly && role !== 'admin' && role !== 'superadmin') return false;
  if (item.aiLeaseImportOnly && role && !canAccessAiLeaseImport(role)) return false;
  if (item.to === '/broker/video-studio' && !isVideoStudioProductEnabled()) return false;
  return true;
}

export function Sidebar({
  sections,
  managedProperties = [],
  managedPropertiesLoading = false,
  sharedProperties = [],
  onClose,
}: SidebarProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { prefs, setPrefs, resetPrefs } = useNavPreferences();
  const location = useLocation();
  const isSharedOnlyRole = user?.role === 'partner' || user?.role === 'manager';
  const [managedOpen, setManagedOpen] = useState(false);
  const [sharedOpen, setSharedOpen] = useState(false);
  const [navEditMode, setNavEditMode] = useState(false);
  const dragPath = useRef<string | null>(null);
  const dragSection = useRef<string | null>(null);
  const isMobileDrawer = Boolean(onClose);
  const collapsed = prefs.sidebarCollapsed && !isMobileDrawer;

  const visibleSections = useMemo(() => {
    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => itemVisible(item, user?.role)),
      }))
      .filter((section) => section.items.length > 0);
  }, [sections, user?.role]);

  const allowedPaths = useMemo(() => {
    const set = new Set<string>();
    for (const section of visibleSections) {
      for (const item of section.items) set.add(item.to);
    }
    return set;
  }, [visibleSections]);

  const safePrefs = useMemo(() => applyAllowedPaths(prefs, allowedPaths), [prefs, allowedPaths]);

  const orderedSections = useMemo(() => {
    return orderSections(visibleSections, safePrefs.sectionOrder).map((section) => ({
      ...section,
      items: orderByPreference(section.items, safePrefs.itemOrder[section.title]),
    }));
  }, [visibleSections, safePrefs.sectionOrder, safePrefs.itemOrder]);

  const itemByPath = useMemo(() => {
    const map = new Map<string, NavItem>();
    for (const section of orderedSections) {
      for (const item of section.items) map.set(item.to, item);
    }
    return map;
  }, [orderedSections]);

  const pinnedItems = safePrefs.pinned
    .map((path) => itemByPath.get(path))
    .filter((item): item is NavItem => Boolean(item));

  const activePropertyId =
    location.pathname.match(/^\/broker\/properties\/([^/]+)/)?.[1] ??
    new URLSearchParams(location.search).get('property');

  const { expandedPropertyId, toggleExpand } = usePropertySidebarExpansion(activePropertyId);

  const isManagedSectionActive =
    location.pathname.startsWith('/broker/properties') ||
    location.pathname.startsWith('/broker/reports') ||
    (location.pathname.startsWith('/broker/lease-import') && Boolean(new URLSearchParams(location.search).get('property'))) ||
    (location.pathname.startsWith('/broker/lease-drafts') && Boolean(new URLSearchParams(location.search).get('property'))) ||
    ['/broker/units', '/broker/tenants', '/broker/leases', '/broker/payments', '/broker/documents'].some(
      (path) => location.pathname.startsWith(path),
    );

  useEffect(() => {
    if (isManagedSectionActive) setManagedOpen(true);
  }, [isManagedSectionActive]);

  const handleQuickAdd = (e: React.MouseEvent, type: QuickAddType, propertyId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    openQuickAdd(type, propertyId ? { propertyId } : undefined);
    onClose?.();
  };

  const persist = (next: typeof prefs) => setPrefs(applyAllowedPaths(next, allowedPaths));

  const currentItemOrder = (sectionTitle: string, favorite = false) => {
    if (favorite) return pinnedItems.map((item) => item.to);
    return orderedSections.find((section) => section.title === sectionTitle)?.items.map((item) => item.to) ?? [];
  };

  const reorderItem = (sectionTitle: string, from: string, to: string) => {
    persist({
      ...safePrefs,
      itemOrder: { ...safePrefs.itemOrder, [sectionTitle]: moveInList(currentItemOrder(sectionTitle), from, to) },
    });
  };

  const shiftItem = (sectionTitle: string, path: string, direction: -1 | 1, favorite = false) => {
    if (favorite) {
      persist({ ...safePrefs, pinned: shiftInList(safePrefs.pinned, path, direction) });
      return;
    }
    persist({
      ...safePrefs,
      itemOrder: {
        ...safePrefs.itemOrder,
        [sectionTitle]: shiftInList(currentItemOrder(sectionTitle), path, direction),
      },
    });
  };

  const renderItem = (item: NavItem, sectionTitle: string, favorite = false) => {
    const Icon = item.icon;
    const isManagedPropertiesItem = item.to === '/broker/properties';
    const pinned = safePrefs.pinned.includes(item.to);
    const active = isBrokerGlobalNavActive(item.to, location.pathname, location.search, item.end);
    return (
      <li
        key={`${favorite ? 'fav' : sectionTitle}-${item.to}`}
        data-nav-path={item.to}
        onDragOver={(event) => event.preventDefault()}
        onDrop={() => {
          const from = dragPath.current;
          if (!from) return;
          if (favorite) {
            persist({ ...safePrefs, pinned: moveInList(safePrefs.pinned, from, item.to) });
          } else {
            reorderItem(sectionTitle, from, item.to);
          }
          dragPath.current = null;
        }}
      >
        <div className="group flex min-w-0 flex-nowrap items-center gap-0.5">
          {!collapsed && navEditMode && (
            <button
              type="button"
              draggable
              aria-label={`גרירת ${item.label}`}
              title="גררו לשינוי סדר"
              className="grid h-8 w-6 shrink-0 cursor-grab place-items-center text-muted-foreground/70"
              onDragStart={() => {
                dragPath.current = item.to;
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  shiftItem(sectionTitle, item.to, -1, favorite);
                }
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  shiftItem(sectionTitle, item.to, 1, favorite);
                }
              }}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}
          {!collapsed && navEditMode && (
            <span className="flex flex-col">
              <button
                type="button"
                aria-label={`העלאת ${item.label}`}
                className="grid h-4 w-5 place-items-center text-muted-foreground hover:text-foreground"
                onClick={() => shiftItem(sectionTitle, item.to, -1, favorite)}
              >
                <ChevronUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={`הורדת ${item.label}`}
                className="grid h-4 w-5 place-items-center text-muted-foreground hover:text-foreground"
                onClick={() => shiftItem(sectionTitle, item.to, 1, favorite)}
              >
                <ChevronDown className="h-3 w-3" />
              </button>
            </span>
          )}
          {isManagedPropertiesItem && !collapsed && (
            <button
              type="button"
              aria-label={managedOpen ? 'סגור רשימת נכסים' : 'פתח רשימת נכסים'}
              aria-expanded={managedOpen}
              onClick={() => setManagedOpen((open) => !open)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft
                className={cn('h-4 w-4 transition-transform duration-200', managedOpen && '-rotate-90')}
              />
            </button>
          )}
          <NavLink
            to={item.to}
            end={item.end}
            title={collapsed ? item.label : undefined}
            onClick={onClose}
            className={() =>
              cn(
                'flex h-9 min-h-9 flex-1 items-center gap-2 overflow-hidden rounded-md px-2.5 text-[14px] font-medium transition-colors',
                collapsed && 'justify-center px-2',
                active && isManagedPropertiesItem && managedOpen && activePropertyId && !collapsed
                  ? 'font-semibold text-primary hover:bg-muted'
                  : active
                    ? 'bg-primary/10 font-medium text-primary'
                    : 'text-sidebar-foreground/85 hover:bg-muted hover:text-sidebar-foreground',
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            {!collapsed && (
              <span className="min-w-0 flex-1 truncate whitespace-nowrap text-[14px]">{item.label}</span>
            )}
            {!collapsed && isManagedPropertiesItem && managedProperties.length > 0 ? (
              <span className="shrink-0 text-[12px] tabular-nums text-sidebar-foreground/70">{managedProperties.length}</span>
            ) : null}
          </NavLink>
          {!collapsed && (
            <button
              type="button"
              aria-pressed={pinned}
              aria-label={pinned ? `הסרת נעיצה: ${item.label}` : `נעיצה: ${item.label}`}
              title={pinned ? 'הסרת נעיצה' : 'נעיצה'}
              className={cn(
                'grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground',
                pinned
                  ? 'text-primary opacity-100'
                  : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 max-lg:opacity-70',
              )}
              onClick={() => persist(togglePinned(safePrefs, item.to))}
            >
              <Pin className={cn('h-3.5 w-3.5', pinned && 'fill-current')} />
            </button>
          )}
          {!collapsed && (item.addNew || item.addNewTo) && (
            <button
              type="button"
              title={item.addNewLabel ?? `הוסף ${item.label}`}
              aria-label={item.addNewLabel ?? `הוסף ${item.label}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary opacity-0 hover:bg-primary/10 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 max-lg:opacity-70 touch-manipulation"
              onClick={(e) => {
                if (item.addNew) {
                  handleQuickAdd(e, item.addNew as QuickAddType);
                  return;
                }
                e.preventDefault();
                e.stopPropagation();
                if (item.addNewTo) navigate(item.addNewTo);
                onClose?.();
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isManagedPropertiesItem && managedOpen && !collapsed && (
          <ul className="me-2 mt-1 space-y-0.5 border-s border-border ps-3">
            {managedPropertiesLoading ? (
              <li className="px-2 py-2 text-xs text-muted-foreground">טוען נכסים...</li>
            ) : managedProperties.length === 0 ? (
              <li className="px-2 py-2 text-xs text-muted-foreground">
                {isSharedOnlyRole ? 'אין נכסים משותפים' : 'אין נכסים מנוהלים'}
              </li>
            ) : (
              managedProperties.map((prop) => (
                <PropertySidebarPropertyTree
                  key={prop.id}
                  prop={prop}
                  activePropertyId={activePropertyId}
                  expandedPropertyId={expandedPropertyId}
                  onToggleExpand={toggleExpand}
                  onNavigate={onClose}
                  allowCreate={!isSharedOnlyRole}
                />
              ))
            )}
          </ul>
        )}
      </li>
    );
  };

  return (
    <aside
      className={cn(
        'flex h-[100dvh] flex-col border-s border-sidebar-border bg-sidebar text-sidebar-foreground',
        collapsed ? 'w-[4.75rem]' : 'w-[17.5rem]',
      )}
    >
      <div
        className={cn(
          'flex items-center gap-2 border-b border-sidebar-border px-3 py-2.5',
          collapsed && 'justify-center px-2',
        )}
      >
        {collapsed ? (
          <Logo size="sm" showBeta={false} className="justify-center [&_span]:hidden" />
        ) : (
          <Logo size="sm" className="min-w-0 flex-1 [&_.text-foreground]:text-sidebar-foreground" />
        )}
        {!isMobileDrawer && (
          <button
            type="button"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => persist({ ...safePrefs, sidebarCollapsed: !safePrefs.sidebarCollapsed })}
            aria-pressed={safePrefs.sidebarCollapsed}
            aria-label={safePrefs.sidebarCollapsed ? 'הרחבת התפריט' : 'כיווץ התפריט'}
            title={safePrefs.sidebarCollapsed ? 'הרחבת התפריט' : 'כיווץ התפריט'}
          >
            {safePrefs.sidebarCollapsed ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-x-hidden overflow-y-auto p-3" aria-label="ניווט ראשי">
        {pinnedItems.length > 0 && (
          <div className="mb-4">
            {!collapsed && (
              <p className="mb-2 px-3 text-xs font-semibold text-muted-foreground">מועדפים</p>
            )}
            <ul className="space-y-0.5">
              {pinnedItems.map((item) => renderItem(item, 'מועדפים', true))}
            </ul>
          </div>
        )}

        {orderedSections.map((section) => {
          const sectionCollapsed = safePrefs.collapsedSections.includes(section.title);
          return (
            <div
              key={section.title || 'main'}
              className="mb-2 border-b border-sidebar-border/70 pb-2 last:border-b-0"
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                const from = dragSection.current;
                if (!from || !section.title) return;
                const current = safePrefs.sectionOrder.length
                  ? safePrefs.sectionOrder
                  : orderedSections.map((row) => row.title);
                persist({ ...safePrefs, sectionOrder: moveInList(current, from, section.title) });
                dragSection.current = null;
              }}
            >
              {section.title && !collapsed && (
                <button
                  type="button"
                  draggable
                  onDragStart={() => {
                    dragSection.current = section.title;
                  }}
                  className="mb-1 flex h-9 w-full items-center gap-2 overflow-hidden rounded-md px-2 text-[16px] font-semibold text-sidebar-foreground hover:bg-muted"
                  aria-expanded={!sectionCollapsed}
                  onClick={() => persist(toggleCollapsedSection(safePrefs, section.title))}
                >
                  {(() => {
                    const SectionIcon = SECTION_ICONS[section.title] ?? FolderOpen;
                    return <SectionIcon className="h-4 w-4 shrink-0 text-sidebar-foreground/80" />;
                  })()}
                  <span className="min-w-0 flex-1 truncate">{section.title}</span>
                  <ChevronLeft
                    className={cn('h-3.5 w-3.5 shrink-0 transition-transform', !sectionCollapsed && '-rotate-90')}
                  />
                </button>
              )}
              {(!sectionCollapsed || collapsed) && (
                <ul className="space-y-0.5">
                  {section.items.map((item) => renderItem(item, section.title))}
                </ul>
              )}
            </div>
          );
        })}

        {sharedProperties.length > 0 && !collapsed && (
          <div className="mt-4 border-t border-sidebar-border pt-4">
            <button
              type="button"
              onClick={() => setSharedOpen(!sharedOpen)}
              aria-expanded={sharedOpen}
              className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold text-muted-foreground"
            >
              <ChevronLeft
                className={cn('h-3.5 w-3.5 transition-transform duration-200', sharedOpen && '-rotate-90')}
              />
              נכסים ששותפו איתי
              {!sharedOpen && (
                <span className="text-[10px] font-normal">({sharedProperties.length})</span>
              )}
            </button>
            {sharedOpen && (
              <ul className="mt-1 space-y-0.5">
                {sharedProperties.map((prop) => {
                  const PermIcon = PERMISSION_ICONS[prop.permissionLevel];
                  return (
                    <li key={prop.id}>
                      <NavLink
                        to={`/broker/properties/${prop.id}`}
                        className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <span className="flex-1 truncate">{prop.title}</span>
                        <span title={PERMISSION_LABELS[prop.permissionLevel]}>
                          <PermIcon className="h-3.5 w-3.5 text-primary" />
                        </span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </nav>

      {user && (
        <div className={cn('border-t border-sidebar-border p-3', collapsed && 'px-2')}>
          {!collapsed && navEditMode ? (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
              <span>מצב התאמה אישית</span>
              <button type="button" className="font-medium underline" onClick={() => setNavEditMode(false)}>
                סיום
              </button>
            </div>
          ) : null}
          {!collapsed && (
            <div className="flex items-center gap-3" data-testid="sidebar-user-card">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white">
                {getInitials(user.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.full_name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ROLE_LABELS[user.role]} · {user.email}
                </p>
              </div>
              <SidebarUserMenu
                editMode={navEditMode}
                onToggleEdit={() => setNavEditMode((open) => !open)}
                onResetDefaults={() => resetPrefs()}
                onSignOut={() => signOut()}
              />
            </div>
          )}
          {collapsed && !isMobileDrawer && (
            <Button
              variant="outline"
              size="sm"
              className="mb-2 w-full"
              title={navEditMode ? 'סיום התאמה אישית' : 'התאמה אישית של התפריט'}
              aria-label={navEditMode ? 'סיום התאמה אישית' : 'התאמה אישית של התפריט'}
              onClick={() => setNavEditMode((open) => !open)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          {collapsed ? (
            <Button variant="outline" size="sm" className="w-full" title="התנתקות" aria-label="התנתקות" onClick={() => signOut()}>
              <LogOut className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      )}
    </aside>
  );
}

export function SidebarOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <button
      type="button"
      aria-label="סגור תפריט"
      className="fixed inset-0 z-40 overlay-blur lg:hidden"
      onClick={onClose}
    />
  );
}

export function MobileSidebarDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const drawerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    drawerRef.current?.toggleAttribute('inert', !open);
  }, [open]);

  return (
    <div
      ref={drawerRef}
      className={cn(
        'fixed inset-y-0 start-0 z-50 overflow-hidden transition-[width,transform] duration-200 ease-out lg:hidden',
        open
          ? 'visible w-[17.5rem] max-w-[calc(100vw-0.75rem)] translate-x-0'
          : 'invisible w-0 max-w-0 translate-x-full pointer-events-none',
      )}
      aria-hidden={!open}
      tabIndex={open ? undefined : -1}
    >
      <div className="h-full w-[17.5rem] shrink-0">{children}</div>
      {open && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 end-[-2.75rem] grid h-10 w-10 place-items-center rounded-lg bg-card text-muted-foreground shadow-md"
          aria-label="סגור תפריט"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
