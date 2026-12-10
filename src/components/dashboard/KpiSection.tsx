import type { ReactNode } from 'react';
import { KpiActiveFilterBar } from './KpiActiveFilterBar';
import { StatCardGrid } from './StatCard';

type KpiSectionProps = {
  children: ReactNode;
  activeFilterLabel?: string | null;
  onClearFilter?: () => void;
  gridClassName?: string;
};

/** KPI grid + optional active filter bar (mobile drill-down). */
export function KpiSection({ children, activeFilterLabel, onClearFilter, gridClassName }: KpiSectionProps) {
  return (
    <div className="space-y-3">
      <StatCardGrid className={gridClassName}>{children}</StatCardGrid>
      {activeFilterLabel && onClearFilter ? (
        <KpiActiveFilterBar label={activeFilterLabel} onClear={onClearFilter} />
      ) : null}
    </div>
  );
}