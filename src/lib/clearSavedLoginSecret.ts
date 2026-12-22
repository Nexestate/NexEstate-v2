const LEGACY_REMEMBER_KEY = 'nexestate-remember-login';

/** Removes only the old password cache. Leaves theme, nav, drafts, and the auth session untouched. */
export function clearSavedLoginSecret(): void {
  try {
    localStorage.removeItem(LEGACY_REMEMBER_KEY);
  } catch {
    /* private mode or blocked storage */
  }
}
