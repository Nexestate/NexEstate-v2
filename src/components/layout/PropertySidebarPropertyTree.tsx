import { ChevronLeft, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd, type QuickAddType } from '../../contexts/QuickAddContext';
import { isPropertySubNavActive } from '../../lib/propertyNav';
import {
  filterLeaseSidebarItems,
  isAnyPropertyLeaseNavActive,
  isPropertyLeaseSidebarActive,
  propertyLeaseSidebarHref,
  type PropertyLeaseSidebarKey,
} from '../../lib/propertyLeaseSidebarNav';
import {
  PROPERTY_SIDEBAR_LABELS,
  PROPERTY_SIDEBAR_MORE,
  PROPERTY_SIDEBAR_PRIMARY,
  propertySidebarHref,
  sidebarCountForSection,
} from '../../lib/propertySidebarNav';
import type { ManagedPropertySidebarItem } from '../../lib/services/brokerStatsService';
import { cn } from '../../lib/utils';

const SECTION_CREATE: Partial<Record<(typeof PROPERTY_SIDEBAR_PRIMARY)[number], { type: QuickAddType; label: string }>> = {
  units: { type: 'unit', label: 'הוספת יחידה' },
  tenants: { type: 'tenant', label: 'הוספת שוכר' },
  leases: { type: 'lease', label: 'הוספת חוזה' },
  payments: { type: 'payment', label: 'הוספת תשלום' },
};

const SUB_LINK =
  'flex min-h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] leading-snug whitespace-nowrap transition-colors';
const SUB_LINK_ACTIVE = 'bg-primary/10 font-medium text-primary';
const SUB_LINK_IDLE = 'text-sidebar-foreground/75 hover:bg-muted hover:text-sidebar-foreground';

type Props = {
  prop: ManagedPropertySidebarItem;
  activePropertyId: string | null;
  expandedPropertyId: string | null;
  onToggleExpand: (id: string) => void;
  onNavigate?: () => void;
  allowCreate?: boolean;
};

export function PropertySidebarPropertyTree({
  prop,
  activePropertyId,
  expandedPropertyId,
  onToggleExpand,
  onNavigate,
  allowCreate = true,
}: Props) {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const expanded = expandedPropertyId === prop.id;
  const isActiveProperty = activePropertyId === prop.id;
  const overviewTo = propertySidebarHref(prop.id, 'overview');
  const overviewActive = isPropertySubNavActive(pathname, search, overviewTo, true);
  const leaseNavActive = isAnyPropertyLeaseNavActive(pathname, search, prop.id);
  const [leasesOpen, setLeasesOpen] = useState(leaseNavActive);
  const leaseItems = filterLeaseSidebarItems(user?.role);

  useEffect(() => {
    if (leaseNavActive) setLeasesOpen(true);
  }, [leaseNavActive]);

  const handleLeaseQuick = (key: PropertyLeaseSidebarKey, event: React.MouseEvent) => {
    if (key !== 'new_lease') return;
    event.preventDefault();
    event.stopPropagation();
    openQuickAdd('lease', { propertyId: prop.id });
    onNavigate?.();
  };

  return (
    <li className="sidebar-property-tree">
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={expanded ? 'סגור תפריט נכס' : 'פתח תפריט נכס'}
          aria-expanded={expanded}
          onClick={() => onToggleExpand(prop.id)}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-sidebar-foreground/70 hover:bg-muted"
        >
          <ChevronLeft className={cn('h-4 w-4 transition-transform', expanded && '-rotate-90')} />
        </button>
        <NavLink
          to={overviewTo}
          onClick={onNavigate}
          title={prop.title}
          className={() =>
            cn(
              'flex min-h-8 min-w-0 flex-1 items-center gap-1 rounded-md px-2.5 py-1.5 text-[14px] font-semibold transition-colors',
              isActiveProperty && overviewActive
                ? 'bg-primary/10 text-primary'
                : isActiveProperty
                  ? 'text-sidebar-foreground'
                  : 'text-sidebar-foreground/80 hover:bg-muted hover:text-sidebar-foreground',
            )
          }
        >
          <span className="truncate">{prop.title}</span>
        </NavLink>
      </div>

      {expanded ? (
        <ul className="me-1 mt-0.5 space-y-0.5 border-s border-sidebar-border/50 ps-3">
          {PROPERTY_SIDEBAR_PRIMARY.map((section) => {
            const to = propertySidebarHref(prop.id, section);
            const count = sidebarCountForSection(prop, section);
            const active =
              section === 'leases'
                ? leaseNavActive
                : isPropertySubNavActive(pathname, search, to, section === 'overview');
            const create = allowCreate ? SECTION_CREATE[section] : undefined;

            if (section === 'leases') {
              return (
                <li key={section} className="space-y-0.5">
                  <div className="group/item flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-expanded={leasesOpen}
                      aria-label={leasesOpen ? 'סגירת תפריט חוזים' : 'פתיחת תפריט חוזים'}
                      onClick={() => setLeasesOpen((v) => !v)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-sidebar-foreground/65 hover:bg-muted"
                    >
                      <ChevronLeft className={cn('h-3.5 w-3.5 transition-transform', leasesOpen && '-rotate-90')} />
                    </button>
                    <NavLink
                      to={to}
                      onClick={onNavigate}
                      className={() => cn(SUB_LINK, active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
                    >
                      <span className="truncate">{PROPERTY_SIDEBAR_LABELS[section]}</span>
                      {count != null && count > 0 ? (
                        <span className="shrink-0 text-[12px] tabular-nums text-sidebar-foreground/70">{count}</span>
                      ) : null}
                    </NavLink>
                    {create ? (
                      <button
                        type="button"
                        title={create.label}
                        aria-label={create.label}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary opacity-0 hover:bg-primary/10 group-hover/item:opacity-100 group-focus-within/item:opacity-100 focus-visible:opacity-100 max-lg:opacity-70"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          openQuickAdd(create.type, { propertyId: prop.id });
                          onNavigate?.();
                        }}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                  {leasesOpen ? (
                    <ul className="me-0 space-y-0.5 border-s border-sidebar-border/35 ps-4">
                      {leaseItems.map((item) => {
                        const leaseTo = propertyLeaseSidebarHref(prop.id, item.key);
                        const leaseActive = isPropertyLeaseSidebarActive(pathname, search, prop.id, item.key);
                        if (item.key === 'new_lease') {
                          return (
                            <li key={item.key}>
                              <button
                                type="button"
                                className={cn('w-full text-start', SUB_LINK, SUB_LINK_IDLE)}
                                onClick={(e) => handleLeaseQuick(item.key, e)}
                              >
                                {item.label}
                              </button>
                            </li>
                          );
                        }
                        return (
                          <li key={item.key}>
                            <NavLink
                              to={leaseTo}
                              onClick={onNavigate}
                              className={() => cn(SUB_LINK, leaseActive ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
                            >
                              {item.label}
                            </NavLink>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            }

            return (
              <li key={section} className="group/item flex items-center gap-0.5">
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={() => cn(SUB_LINK, active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
                >
                  <span className="truncate">{PROPERTY_SIDEBAR_LABELS[section]}</span>
                  {count != null && count > 0 ? (
                    <span className="shrink-0 text-[12px] tabular-nums text-sidebar-foreground/70">{count}</span>
                  ) : null}
                </NavLink>
                {create ? (
                  <button
                    type="button"
                    title={create.label}
                    aria-label={create.label}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary opacity-0 hover:bg-primary/10 group-hover/item:opacity-100 group-focus-within/item:opacity-100 focus-visible:opacity-100 max-lg:opacity-70"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      openQuickAdd(create.type, { propertyId: prop.id });
                      onNavigate?.();
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                ) : null}
              </li>
            );
          })}
          <li className="pt-1">
            <p className="px-2.5 pb-0.5 text-xs font-semibold text-sidebar-foreground/45">עוד</p>
          </li>
          {PROPERTY_SIDEBAR_MORE.map((section) => {
            const to = propertySidebarHref(prop.id, section);
            const active = isPropertySubNavActive(pathname, search, to);
            return (
              <li key={section}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={() => cn(SUB_LINK, active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
                >
                  {PROPERTY_SIDEBAR_LABELS[section]}
                </NavLink>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

/** Keeps only the active property expanded when route changes. */
export function usePropertySidebarExpansion(activePropertyId: string | null) {
  const [expandedPropertyId, setExpandedPropertyId] = useState<string | null>(null);

  useEffect(() => {
    if (activePropertyId) setExpandedPropertyId(activePropertyId);
  }, [activePropertyId]);

  const toggleExpand = (id: string) => {
    setExpandedPropertyId((current) => (current === id ? null : id));
  };

  return { expandedPropertyId, toggleExpand };
}