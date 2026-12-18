import { ChevronLeft, Eye, LogOut, Pencil, Plus, Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd, type QuickAddType } from '../../contexts/QuickAddContext';
import type { ManagedPropertySidebarItem } from '../../lib/services/brokerStatsService';
import { canAccessAiLeaseImport, ROLE_LABELS } from '../../lib/roles';
import { cn, getInitials } from '../../lib/utils';
import { isBrokerGlobalNavActive } from '../../lib/brokerGlobalNav';
import { isVideoStudioProductEnabled } from '../../lib/productCapabilities';
import type { NavSection, PermissionLevel } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Logo } from './Logo';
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

export function Sidebar({
  sections,
  managedProperties = [],
  managedPropertiesLoading = false,
  sharedProperties = [],
  onClose,
}: SidebarProps) {
  const { user, signOut } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const location = useLocation();
  const isSharedOnlyRole = user?.role === 'partner' || user?.role === 'manager';
  const [managedOpen, setManagedOpen] = useState(false);
  const [sharedOpen, setSharedOpen] = useState(false);

  const activePropertyId =
    location.pathname.match(/^\/broker\/properties\/([^/]+)/)?.[1] ??
    new URLSearchParams(location.search).get('property');

  const { expandedPropertyId, toggleExpand } = usePropertySidebarExpansion(activePropertyId);

  const isManagedSectionActive =
    location.pathname.startsWith('/broker/properties') ||
    location.pathname.startsWith('/broker/reports') ||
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

  return (
    <aside className="flex h-[100dvh] w-[17.5rem] flex-col border-s border-sidebar-border bg-gradient-to-b from-sidebar to-[#050e1a] text-sidebar-foreground">
      <div className="border-b border-sidebar-border/80 p-5">
        <Logo size="sm" className="[&_.text-foreground]:text-sidebar-foreground" />
      </div>

      <nav className="flex-1 overflow-y-auto p-4">
        {sections.map((section) => (
          <div key={section.title || 'main'} className="mb-4">
            {section.title && (
              <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wide text-sidebar-foreground/50">
                {section.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                if (item.adminOnly && user?.role !== 'admin' && user?.role !== 'superadmin') {
                  return null;
                }
                if (item.aiLeaseImportOnly && user?.role && !canAccessAiLeaseImport(user.role)) {
                  return null;
                }
                if (item.to === '/broker/video-studio' && !isVideoStudioProductEnabled()) {
                  return null;
                }
                const Icon = item.icon;
                const isManagedPropertiesItem = item.to === '/broker/properties';
                return (
                  <li key={item.to}>
                    <div className="flex items-center gap-1">
                      {isManagedPropertiesItem && (
                        <button
                          type="button"
                          aria-label={managedOpen ? 'סגור רשימת נכסים' : 'פתח רשימת נכסים'}
                          aria-expanded={managedOpen}
                          onClick={() => setManagedOpen((open) => !open)}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-sidebar-foreground/65 hover:bg-white/10 hover:text-sidebar-foreground"
                        >
                          <ChevronLeft
                            className={cn(
                              'h-4 w-4 transition-transform duration-200',
                              managedOpen && '-rotate-90',
                            )}
                          />
                        </button>
                      )}
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={onClose}
                        className={() =>
                          cn(
                            'flex flex-1 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                            isBrokerGlobalNavActive(item.to, location.pathname, location.search, item.end)
                              ? 'border-s-2 border-primary bg-gradient-to-l from-primary/20 to-transparent font-semibold text-primary shadow-sm'
                              : 'text-sidebar-foreground/65 hover:bg-white/10 hover:text-sidebar-foreground',
                          )
                        }
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        <span className="flex-1">{item.label}</span>
                        {isManagedPropertiesItem && !managedOpen && managedProperties.length > 0 && (
                          <span className="text-[10px] text-sidebar-foreground/65">({managedProperties.length})</span>
                        )}
                      </NavLink>
                      {item.addNew && (
                        <button
                          type="button"
                          title={item.addNewLabel ?? `הוסף ${item.label}`}
                          aria-label={item.addNewLabel ?? `הוסף ${item.label}`}
                          className="grid h-8 w-8 min-h-11 min-w-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary hover:bg-primary/20 touch-manipulation"
                          onClick={(e) => handleQuickAdd(e, item.addNew as QuickAddType)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isManagedPropertiesItem && managedOpen && (
                      <ul className="me-2 mt-1 space-y-0.5 border-s border-border ps-3">
                        {managedPropertiesLoading ? (
                          <li className="px-2 py-2 text-xs text-sidebar-foreground/65">טוען נכסים...</li>
                        ) : managedProperties.length === 0 ? (
                          <li className="px-2 py-2 text-xs text-sidebar-foreground/65">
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
                            />
                          ))
                        )}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {sharedProperties.length > 0 && (
          <div className="mt-4 border-t border-sidebar-border pt-4">
            <button
              type="button"
              onClick={() => setSharedOpen(!sharedOpen)}
              aria-expanded={sharedOpen}
              className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/65"
            >
              <ChevronLeft
                className={cn('h-3.5 w-3.5 transition-transform duration-200', sharedOpen && '-rotate-90')}
              />
              נכסים ששותפו איתי
              {!sharedOpen && (
                <span className="text-[10px] font-normal normal-case">({sharedProperties.length})</span>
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
                        className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-sidebar-foreground/65 hover:bg-white/10 hover:text-sidebar-foreground"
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
        <div className="border-t border-sidebar-border p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white">
              {getInitials(user.full_name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.full_name}</p>
              <p className="truncate text-xs text-sidebar-foreground/65">{user.email}</p>
            </div>
          </div>
          <Badge variant="primary" className="mb-3">
            {ROLE_LABELS[user.role]}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => signOut()}
          >
            <LogOut className="h-4 w-4" />
            התנתקות
          </Button>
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
          ? 'w-[17.5rem] max-w-[calc(100vw-0.75rem)] translate-x-0'
          : 'w-0 max-w-0 translate-x-full pointer-events-none',
      )}
      aria-hidden={!open}
      tabIndex={open ? undefined : -1}
    >
      <div className="h-full w-[17.5rem] shrink-0">{children}</div>
      {open && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 end-[-2.75rem] grid h-10 w-10 place-items-center rounded-lg bg-card text-sidebar-foreground/65 shadow-md"
          aria-label="סגור תפריט"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
