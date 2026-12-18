export type DashboardWidgets = {
  chart: boolean;
  tasks: boolean;
  signing: boolean;
  properties: boolean;
};

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgets = {
  chart: true,
  tasks: true,
  signing: true,
  properties: true,
};

function key(userId?: string | null): string {
  return `nexestate.dashboardWidgets.${userId ?? 'anon'}`;
}

export function readDashboardWidgets(userId?: string | null): DashboardWidgets {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return { ...DEFAULT_DASHBOARD_WIDGETS };
    const parsed = JSON.parse(raw) as Partial<DashboardWidgets>;
    return {
      chart: parsed.chart !== false,
      tasks: parsed.tasks !== false,
      signing: parsed.signing !== false,
      properties: parsed.properties !== false,
    };
  } catch {
    return { ...DEFAULT_DASHBOARD_WIDGETS };
  }
}

export function writeDashboardWidgets(userId: string | null | undefined, widgets: DashboardWidgets): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify(widgets));
  } catch {
    /* ignore quota */
  }
}
