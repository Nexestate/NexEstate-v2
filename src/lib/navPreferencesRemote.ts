import { parseNavPreferences, type NavPreferences } from './navPreferences';
import { isDemoMode } from './services/serviceHelpers';
import { supabase } from './supabase';

export const NAV_PREFS_METADATA_KEY = 'nexestate_nav_prefs';

export async function loadRemoteNavPreferences(userId: string): Promise<NavPreferences | null> {
  if (!supabase || isDemoMode()) return null;

  const table = await supabase
    .from('user_ui_preferences')
    .select('nav_prefs')
    .eq('user_id', userId)
    .maybeSingle();
  if (!table.error && table.data?.nav_prefs) {
    return parseNavPreferences(table.data.nav_prefs);
  }

  const { data } = await supabase.auth.getUser();
  const raw = data.user?.user_metadata?.[NAV_PREFS_METADATA_KEY];
  if (!raw) return null;
  return parseNavPreferences(raw);
}

export async function saveRemoteNavPreferences(userId: string, prefs: NavPreferences): Promise<void> {
  if (!supabase || isDemoMode()) return;

  const table = await supabase.from('user_ui_preferences').upsert(
    {
      user_id: userId,
      nav_prefs: prefs,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (!table.error) return;

  const { data } = await supabase.auth.getUser();
  const current = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
  await supabase.auth.updateUser({
    data: { ...current, [NAV_PREFS_METADATA_KEY]: prefs },
  });
}
