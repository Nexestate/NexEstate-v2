import { ChevronLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { isPropertySubNavActive } from '../../lib/propertyNav';
import {
  PROPERTY_SIDEBAR_LABELS,
  PROPERTY_SIDEBAR_MORE,
  PROPERTY_SIDEBAR_PRIMARY,
  propertyAgreementsSidebarHref,
  propertySidebarHref,
  sidebarCountForSection,
} from '../../lib/propertySidebarNav';
import type { ManagedPropertySidebarItem } from '../../lib/services/brokerStatsService';
import { cn } from '../../lib/utils';

type Props = {
  prop: ManagedPropertySidebarItem;
  activePropertyId: string | null;
  expandedPropertyId: string | null;
  onToggleExpand: (id: string) => void;
  onNavigate?: () => void;
};

export function PropertySidebarPropertyTree({
  prop,
  activePropertyId,
  expandedPropertyId,
  onToggleExpand,
  onNavigate,
}: Props) {
  const { pathname, search } = useLocation();
  const expanded = expandedPropertyId === prop.id;
  const isActiveProperty = activePropertyId === prop.id;
  const overviewTo = propertySidebarHref(prop.id, 'overview');
  const overviewActive = isPropertySubNavActive(pathname, search, overviewTo, true);

  return (
    <li>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={expanded ? 'סגור תפריט נכס' : 'פתח תפריט נכס'}
          aria-expanded={expanded}
          onClick={() => onToggleExpand(prop.id)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-sidebar-foreground/65 hover:bg-white/10"
        >
          <ChevronLeft
            className={cn('h-3.5 w-3.5 transition-transform', expanded && '-rotate-90')}
          />
        </button>
        <NavLink
          to={overviewTo}
          onClick={onNavigate}
          title={prop.title}
          className={() =>
            cn(
              'flex min-w-0 flex-1 items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors',
              isActiveProperty && overviewActive
                ? 'bg-primary/10 font-medium text-primary'
                : isActiveProperty
                  ? 'font-medium text-sidebar-foreground'
                  : 'text-sidebar-foreground/65 hover:bg-white/10 hover:text-sidebar-foreground',
            )
          }
        >
          <span className="truncate">{prop.title}</span>
        </NavLink>
      </div>

      {expanded ? (
        <ul className="me-1 mt-0.5 space-y-0.5 border-s border-sidebar-border/40 ps-4">
          {PROPERTY_SIDEBAR_PRIMARY.map((section) => {
            const to = propertySidebarHref(prop.id, section);
            const count = sidebarCountForSection(prop, section);
            const active = isPropertySubNavActive(pathname, search, to, section === 'overview');
            return (
              <li key={section}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={() =>
                    cn(
                      'flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[11px] transition-colors',
                      active
                        ? 'bg-primary/15 font-semibold text-primary'
                        : 'text-sidebar-foreground/60 hover:bg-white/10 hover:text-sidebar-foreground',
                    )
                  }
                >
                  <span>{PROPERTY_SIDEBAR_LABELS[section]}</span>
                  {count != null && count > 0 ? (
                    <span className="tabular-nums text-sidebar-foreground/50">({count})</span>
                  ) : null}
                </NavLink>
              </li>
            );
          })}
          <li className="pt-1">
            <p className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-sidebar-foreground/40">
              עוד
            </p>
          </li>
          {PROPERTY_SIDEBAR_MORE.map((section) => {
            const to = propertySidebarHref(prop.id, section);
            const active = isPropertySubNavActive(pathname, search, to);
            return (
              <li key={section}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={() =>
                    cn(
                      'block rounded-md px-2 py-1 text-[11px]',
                      active
                        ? 'bg-primary/15 font-semibold text-primary'
                        : 'text-sidebar-foreground/60 hover:bg-white/10',
                    )
                  }
                >
                  {PROPERTY_SIDEBAR_LABELS[section]}
                </NavLink>
              </li>
            );
          })}
          <li>
            <NavLink
              to={propertyAgreementsSidebarHref(prop.id)}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'block rounded-md px-2 py-1 text-[11px]',
                  isActive
                    ? 'bg-primary/15 font-semibold text-primary'
                    : 'text-sidebar-foreground/60 hover:bg-white/10',
                )
              }
            >
              הסכמי חתימה
            </NavLink>
          </li>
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