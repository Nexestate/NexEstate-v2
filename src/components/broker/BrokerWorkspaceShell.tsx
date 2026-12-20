import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../ui/EmptyState';
import { FilterBar } from '../ui/FilterBar';
import { PageLoader } from '../ui/PageLoader';
import { WorkspaceBreadcrumb } from '../ui/StickyWorkspaceNav';
import { ViewModeToggle } from './ViewModeToggle';
import { Button } from '../ui/Button';
import { WorkspacePageHeader } from '../workspace/WorkspacePageHeader';

const noopSearch = () => {};

export type BrokerWorkspaceScope = 'global' | 'property';

export type BreadcrumbItem = { label: string; to?: string };

export type WorkspaceEmptyState = {
  icon: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export type BrokerWorkspacePageHeader = {
  title: string;
  titleEn?: string;
  description?: string;
};

export interface BrokerWorkspaceShellProps {
  scope: BrokerWorkspaceScope;
  /** Bspace-style in-page title block (replaces default global scope line when set). */
  pageHeader?: BrokerWorkspacePageHeader;
  /** Short context line under breadcrumbs (global vs property). */
  scopeDescription?: string;
  /** Property scope — link back to property overview / all items. */
  scopeLinks?: { propertyId?: string; propertyLabel?: string; allItemsHref?: string; allItemsLabel?: string };
  breadcrumbs?: BreadcrumbItem[];
  kpis?: ReactNode;
  actions?: ReactNode;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  viewMode?: 'cards' | 'table';
  onViewModeChange?: (mode: 'cards' | 'table') => void;
  showViewToggle?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: WorkspaceEmptyState | null;
  footer?: ReactNode;
  children?: ReactNode;
}

export function BrokerWorkspaceShell({
  scope,
  pageHeader,
  scopeDescription,
  scopeLinks,
  breadcrumbs,
  kpis,
  actions,
  search,
  onSearchChange,
  searchPlaceholder = 'חיפוש...',
  filters,
  viewMode = 'table',
  onViewModeChange,
  showViewToggle = false,
  loading = false,
  error = null,
  onRetry,
  empty = null,
  footer,
  children,
}: BrokerWorkspaceShellProps) {
  if (loading) return <PageLoader />;

  const showEmpty = !error && empty && !children;

  return (
    <div className="workspace-page-stack overflow-x-hidden">
      {breadcrumbs && breadcrumbs.length > 0 ? <WorkspaceBreadcrumb items={breadcrumbs} /> : null}

      {pageHeader ? (
        <WorkspacePageHeader
          title={pageHeader.title}
          titleEn={pageHeader.titleEn}
          description={
            pageHeader.description ??
            (scope === 'global' ? 'מציג נתונים מכל הנכסים המורשים בחשבון' : scopeDescription)
          }
          actions={actions}
          kpis={kpis}
        />
      ) : (
        <>
          {scopeDescription ? (
            <p className="text-sm text-muted-foreground">{scopeDescription}</p>
          ) : scope === 'global' ? (
            <p className="text-sm text-muted-foreground">מציג נתונים מכל הנכסים המורשים בחשבון</p>
          ) : null}
          {actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null}
          {kpis}
        </>
      )}

      {scopeLinks?.propertyId && (
        <p className="text-sm text-muted-foreground">
          מסונן לפי נכס —{' '}
          <Link to={`/broker/properties/${scopeLinks.propertyId}`} className="text-primary hover:underline">
            {scopeLinks.propertyLabel ?? 'עמוד הנכס'}
          </Link>
          {scopeLinks.allItemsHref ? (
            <>
              {' · '}
              <Link to={scopeLinks.allItemsHref} className="text-primary hover:underline">
                {scopeLinks.allItemsLabel ?? 'הצג הכל'}
              </Link>
            </>
          ) : null}
        </p>
      )}

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          {onRetry ? (
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              נסה שוב
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="dashboard-section surface-bspace-card section-flat-mobile space-y-4">
        {(search !== undefined && onSearchChange) || filters || showViewToggle ? (
          <FilterBar search={search ?? ''} onSearchChange={onSearchChange ?? noopSearch} placeholder={searchPlaceholder}>
            <div className="flex flex-wrap items-center gap-2">
              {filters}
              {showViewToggle && onViewModeChange ? (
                <ViewModeToggle value={viewMode} onChange={onViewModeChange} />
              ) : null}
            </div>
          </FilterBar>
        ) : null}

        {showEmpty && empty ? (
          <EmptyState
            icon={empty.icon}
            title={empty.title}
            description={empty.description}
            actionLabel={empty.actionLabel}
            onAction={empty.onAction}
          />
        ) : (
          <div data-workspace-results className="min-h-0">
            {children}
          </div>
        )}

        {footer}
      </div>
    </div>
  );
}