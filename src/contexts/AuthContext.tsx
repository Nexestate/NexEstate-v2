import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { claimPendingInvites } from '../lib/claimPendingInvites';
import { appUrl } from '../lib/appUrl';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getDashboardPath } from '../lib/roles';
import { logAuthError, normalizeSignupMetadata } from '../lib/authErrors';
import { mfaChallengeRequired } from '../lib/authMfa';
import {
  updateProfile as updateProfileRecord,
  type ProfileUpdatePayload,
} from '../lib/services/profilesService';
import type { Profile, UserRole } from '../types';

interface SignUpData {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
}

export interface SignUpResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  mfaPending: boolean;
  signIn: (email: string, password: string) => Promise<{ mfaRequired: boolean }>;
  verifyMfaLogin: (code: string) => Promise<void>;
  cancelMfaLogin: () => Promise<void>;
  signUp: (data: SignUpData) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendConfirmationEmail: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<void>;
  refreshProfile: () => Promise<void>;
  getRedirectPath: () => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_STORAGE_KEY = 'nexestate-demo-user';

const DEMO_USER: Profile = {
  id: 'demo-user-1',
  email: 'viner.michael@gmail.com',
  full_name: 'מיכאל וינר',
  phone: '050-1234567',
  role: 'broker',
  company: 'NexEstate',
  license_number: '123456',
};

function loadDemoUser(): Profile | null {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

function saveDemoUser(user: Profile | null) {
  if (user) localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(user));
  else localStorage.removeItem(DEMO_STORAGE_KEY);
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error || !data) return null;
  return data as Profile;
}

async function applySessionUser(
  userId: string,
  email: string | undefined,
  setUser: (p: Profile | null) => void,
) {
  if (email) {
    const claimed = await claimPendingInvites(userId, email);
    if (claimed > 0) {
      window.dispatchEvent(new CustomEvent('nexestate:invites-claimed'));
    }
  }
  const profile = await fetchProfile(userId);
  setUser(profile);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaPending, setMfaPending] = useState(false);
  const isDemoMode = !isSupabaseConfigured;

  const readMfaPending = useCallback(async (): Promise<boolean> => {
    if (!supabase || isDemoMode) return false;
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) return false;
    return mfaChallengeRequired(data);
  }, [isDemoMode]);

  const refreshProfile = useCallback(async () => {
    if (!user || isDemoMode) return;
    const p = await fetchProfile(user.id);
    if (p) setUser(p);
  }, [user, isDemoMode]);

  useEffect(() => {
    if (isDemoMode) {
      setUser(loadDemoUser());
      setLoading(false);
      return;
    }
    if (!supabase) {
      setLoading(false);
      return;
    }

    // Recovery / OAuth hash tokens on first load
    const hash = window.location.hash;
    if (hash.includes('access_token')) {
      const params = new URLSearchParams(hash.slice(1));
      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');
      if (access_token && refresh_token) {
        void supabase.auth.setSession({ access_token, refresh_token }).then(() => {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        });
      }
    }

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        const pending = await readMfaPending();
        setMfaPending(pending);
        if (!pending) {
          await applySessionUser(session.user.id, session.user.email, setUser);
        } else {
          setUser(null);
        }
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        const pending = await readMfaPending();
        setMfaPending(pending);
        if (pending) {
          setUser(null);
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          if (session.user.email) {
            const claimed = await claimPendingInvites(session.user.id, session.user.email);
            if (claimed > 0) {
              window.dispatchEvent(new CustomEvent('nexestate:invites-claimed'));
            }
          }
        }
        const profile = await fetchProfile(session.user.id);
        setUser(profile);
      } else {
        setMfaPending(false);
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [isDemoMode, readMfaPending]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (isDemoMode) {
        const role = email.includes('admin')
          ? ('admin' as const)
          : email.includes('buyer')
            ? ('buyer' as const)
            : ('broker' as const);
        const demoUser: Profile = {
          ...DEMO_USER,
          email,
          role,
          full_name: email.split('@')[0] || DEMO_USER.full_name,
        };
        saveDemoUser(demoUser);
        setUser(demoUser);
        return { mfaRequired: false };
      }
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        logAuthError('signIn', error);
        if (error.message.toLowerCase().includes('email not confirmed')) {
          throw new Error('EMAIL_NOT_CONFIRMED');
        }
        throw error;
      }
      if (data.user) {
        const pending = await readMfaPending();
        setMfaPending(pending);
        if (pending) {
          setUser(null);
          return { mfaRequired: true };
        }
        await applySessionUser(data.user.id, data.user.email, setUser);
        const profile = await fetchProfile(data.user.id);
        if (!profile) throw new Error('PROFILE_MISSING');
        setUser(profile);
      }
      return { mfaRequired: false };
    },
    [isDemoMode, readMfaPending],
  );

  const verifyMfaLogin = useCallback(
    async (code: string) => {
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
      const factors = await supabase.auth.mfa.listFactors();
      const totp = factors.data?.totp?.find((factor) => factor.status === 'verified');
      if (!totp) throw new Error('לא נמצא אימות דו־שלבי פעיל לחשבון.');
      const challenge = await supabase.auth.mfa.challenge({ factorId: totp.id });
      if (challenge.error || !challenge.data) throw new Error('לא ניתן לאמת את הקוד כרגע. נסו שוב.');
      const verified = await supabase.auth.mfa.verify({
        factorId: totp.id,
        challengeId: challenge.data.id,
        code: code.trim(),
      });
      if (verified.error) throw new Error('הקוד שגוי או שפג תוקפו. נסו שוב.');
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('ההתחברות לא הושלמה.');
      setMfaPending(false);
      await applySessionUser(data.user.id, data.user.email, setUser);
      const profile = await fetchProfile(data.user.id);
      if (!profile) throw new Error('PROFILE_MISSING');
      setUser(profile);
    },
    [],
  );

  const cancelMfaLogin = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setMfaPending(false);
    setUser(null);
  }, []);

  const signUp = useCallback(
    async ({ email, password, fullName, role }: SignUpData): Promise<SignUpResult> => {
      if (isDemoMode) {
        const demoUser: Profile = {
          id: `demo-${Date.now()}`,
          email,
          full_name: fullName,
          role,
        };
        saveDemoUser(demoUser);
        setUser(demoUser);
        return { needsEmailConfirmation: false };
      }
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');

      const metadata = normalizeSignupMetadata(fullName, role);
      console.info('[Auth:signUp] metadata', metadata);

      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: metadata,
          emailRedirectTo: appUrl('/auth/callback'),
        },
      });

      if (error) {
        logAuthError('signUp', error);
        throw error;
      }

      console.info('[Auth:signUp] response', {
        userId: data.user?.id,
        identities: data.user?.identities?.length,
        hasSession: Boolean(data.session),
      });

      // Supabase returns empty identities when email already exists (anti-enumeration)
      if (data.user && data.user.identities?.length === 0) {
        throw new Error('ALREADY_REGISTERED');
      }

      if (data.session && data.user) {
        await applySessionUser(data.user.id, data.user.email, setUser);
        const profile = await fetchProfile(data.user.id);
        if (profile) setUser(profile);
        return { needsEmailConfirmation: false };
      }

      if (data.user?.email) {
        await claimPendingInvites(data.user.id, data.user.email);
      }

      return { needsEmailConfirmation: true };
    },
    [isDemoMode],
  );

  const signInWithGoogle = useCallback(async () => {
    if (isDemoMode) {
      const demoUser: Profile = { ...DEMO_USER, email: 'google-demo@nexestate.co' };
      saveDemoUser(demoUser);
      setUser(demoUser);
      return;
    }
    if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: appUrl('/auth/callback'),
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
  }, [isDemoMode]);

  const resetPassword = useCallback(
    async (email: string) => {
      if (isDemoMode) return;
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: appUrl('/reset-password'),
      });
      if (error) throw error;
    },
    [isDemoMode],
  );

  const resendConfirmationEmail = useCallback(
    async (email: string) => {
      if (isDemoMode) return;
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: appUrl('/auth/callback'),
        },
      });
      if (error) throw error;
    },
    [isDemoMode],
  );

  const updatePassword = useCallback(
    async (password: string) => {
      if (isDemoMode) return;
      if (!supabase) throw new Error('החיבור למערכת אינו זמין כרגע.');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
    [isDemoMode],
  );

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      if (!user) throw new Error('Not authenticated');
      if (isDemoMode) {
        const updated: Profile = {
          ...user,
          full_name: payload.full_name ?? user.full_name,
          phone: payload.phone ?? undefined,
          company: payload.company ?? undefined,
          license_number: payload.license_number ?? undefined,
        };
        saveDemoUser(updated);
        setUser(updated);
        return;
      }
      const updated = await updateProfileRecord(user.id, payload);
      setUser(updated);
    },
    [user, isDemoMode],
  );

  const signOut = useCallback(async () => {
    if (isDemoMode) {
      saveDemoUser(null);
      setUser(null);
      return;
    }
    try {
      const { clearVideoStudioSessionOnLogout } = await import('../lib/videoStudio/clearStudioSession');
      clearVideoStudioSessionOnLogout();
    } catch {
      /* studio optional */
    }
    if (supabase) await supabase.auth.signOut();
    setMfaPending(false);
    setUser(null);
  }, [isDemoMode]);

  const getRedirectPath = useCallback(() => {
    if (!user) return '/login';
    return getDashboardPath(user.role);
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isDemoMode,
      mfaPending,
      signIn,
      verifyMfaLogin,
      cancelMfaLogin,
      signUp,
      signOut,
      signInWithGoogle,
      resetPassword,
      resendConfirmationEmail,
      updatePassword,
      updateProfile,
      refreshProfile,
      getRedirectPath,
    }),
    [
      user,
      loading,
      isDemoMode,
      mfaPending,
      signIn,
      verifyMfaLogin,
      cancelMfaLogin,
      signUp,
      signOut,
      signInWithGoogle,
      resetPassword,
      resendConfirmationEmail,
      updatePassword,
      updateProfile,
      refreshProfile,
      getRedirectPath,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
