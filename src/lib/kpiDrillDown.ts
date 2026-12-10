import { scrollToWorkspaceResults } from './workspaceScroll';

/** Apply filter and scroll list into view (mobile KPI drill-down). */
export function applyKpiFilter(
  setFilter: () => void,
  options?: { scroll?: boolean },
): void {
  setFilter();
  if (options?.scroll !== false) scrollToWorkspaceResults();
}