import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

type WorkspacePageHeaderProps = {
  title: string;
  titleEn?: string;
  description?: string;
  actions?: ReactNode;
  kpis?: ReactNode;
  className?: string;
};

export function WorkspacePageHeader({
  title,
  titleEn,
  description,
  actions,
  kpis,
  className,
}: WorkspacePageHeaderProps) {
  return (
    <header className={cn('workspace-page-header space-y-4', className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-page-title text-foreground">{title}</h1>
          {titleEn ? (
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground" lang="en" dir="ltr">
              {titleEn}
            </p>
          ) : null}
          {description ? <p className="text-meta max-w-3xl">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
      {kpis ? <div className="workspace-kpi-rail">{kpis}</div> : null}
    </header>
  );
}