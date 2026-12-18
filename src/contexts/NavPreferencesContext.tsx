import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import {
  defaultNavPreferences,
  readNavPreferences,
  writeNavPreferences,
  type NavPreferences,
} from '../lib/navPreferences';
import { loadRemoteNavPreferences, saveRemoteNavPreferences } from '../lib/navPreferencesRemote';

type NavPreferencesContextValue = {
  prefs: NavPreferences;
  setPrefs: (next: NavPreferences | ((prev: NavPreferences) => NavPreferences)) => void;
  resetPrefs: () => void;
};

const NavPreferencesContext = createContext<NavPreferencesContextValue | null>(null);

export function NavPreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const role = user?.role ?? null;
  const [prefs, setPrefsState] = useState<NavPreferences>(() => readNavPreferences(userId, role));
  const dirtyRef = useRef(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    dirtyRef.current = false;
    const local = readNavPreferences(userId, role);
    setPrefsState(local);
    if (!userId) return;
    let cancelled = false;
    void loadRemoteNavPreferences(userId).then((remote) => {
      if (cancelled || dirtyRef.current || !remote) return;
      setPrefsState(remote);
      writeNavPreferences(remote, userId, role);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, role]);

  const persistRemote = useCallback(
    (value: NavPreferences) => {
      if (!userId) return;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        void saveRemoteNavPreferences(userId, value);
      }, 400);
    },
    [userId],
  );

  const setPrefs = useCallback(
    (next: NavPreferences | ((prev: NavPreferences) => NavPreferences)) => {
      dirtyRef.current = true;
      setPrefsState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        writeNavPreferences(value, userId, role);
        persistRemote(value);
        return value;
      });
    },
    [userId, role, persistRemote],
  );

  const resetPrefs = useCallback(() => {
    setPrefs(defaultNavPreferences());
  }, [setPrefs]);

  const value = useMemo(() => ({ prefs, setPrefs, resetPrefs }), [prefs, setPrefs, resetPrefs]);
  return <NavPreferencesContext.Provider value={value}>{children}</NavPreferencesContext.Provider>;
}

export function useNavPreferences() {
  const ctx = useContext(NavPreferencesContext);
  if (!ctx) throw new Error('useNavPreferences must be used within NavPreferencesProvider');
  return ctx;
}
