import { DEFAULT_DASHBOARD_WIDGETS, type DashboardWidgets } from './dashboardPreferences';
import { isDemoMode } from './services/serviceHelpers';
import { supabase } from './supabase';

export const DASHBOARD_WIDGETS_METADATA_KEY = 'nexestate_dashboard_widgets';

function parseWidgets(raw: unknown): DashboardWidgets | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Partial<DashboardWidgets>;
  return {
    chart: rec.chart !== false,
    tasks: rec.tasks !== false,
    signing: rec.signing !== false,
    properties: rec.properties !== false,
  };
}

export async function loadRemoteDashboardWidgets(): Promise<DashboardWidgets | null> {
  if (!supabase || isDemoMode()) return null;
  const { data } = await supabase.auth.getUser();
  return parseWidgets(data.user?.user_metadata?.[DASHBOARD_WIDGETS_METADATA_KEY]) ?? null;
}

export async function saveRemoteDashboardWidgets(widgets: DashboardWidgets): Promise<void> {
  if (!supabase || isDemoMode()) return;
  const { data } = await supabase.auth.getUser();
  const current = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
  await supabase.auth.updateUser({
    data: { ...current, [DASHBOARD_WIDGETS_METADATA_KEY]: widgets ?? DEFAULT_DASHBOARD_WIDGETS },
  });
}
