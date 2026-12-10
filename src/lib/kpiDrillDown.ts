import { scrollToWorkspaceResults } from './workspaceScroll';

/** Apply filter and scroll list into view (mobile KPI drill-down). */
export function applyKpiFilter(
  setFilter: () => void,
  options?: { scroll?: boolean },
): void {
  setFilter();
  if (options?.scroll !== false) scrollToWorkspaceResults();
}

/** Toggle filter: same KPI again clears to `allValue`. */
export function toggleKpiFilter<T extends string>(
  current: T,
  target: T,
  allValue: T,
  apply: (value: T) => void,
): void {
  applyKpiFilter(() => apply(current === target ? allValue : target));
}