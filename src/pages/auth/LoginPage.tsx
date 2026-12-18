import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { sanitizeInternalNext } from '../../lib/safeLoginRedirect';
import { AuthShell } from '../../components/auth/AuthShell';
import { GoogleOAuthHint } from '../../components/auth/GoogleOAuthHint';
import { useAuth } from '../../contexts/AuthContext';
import { getAuthErrorDisplay } from '../../lib/authErrors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function LoginPage() {
  const {
    signIn,
    getRedirectPath,
    isDemoMode,
    signInWithGoogle,
    resendConfirmationEmail,
    mfaPending,
    verifyMfaLogin,
    cancelMfaLogin,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
  const fromPath = fromState?.pathname
    ? `${fromState.pathname}${fromState.search ?? ''}`
    : null;
  const postLoginPath =
    sanitizeInternalNext(searchParams.get('next')) ??
    sanitizeInternalNext(fromPath) ??
    getRedirectPath();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showGoogleOAuthHint, setShowGoogleOAuthHint] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  useEffect(() => {
    const authError = searchParams.get('error');
    const authDesc = searchParams.get('error_description');
    if (!authError) return;

    if (authDesc?.includes('redirect_uri_mismatch') || authError === 'redirect_uri_mismatch') {
      setShowGoogleOAuthHint(true);
      setError('שגיאת Google OAuth: Redirect URI לא תואם');
    } else {
      setError('שגיאה בהתחברות עם Google');
    }

    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      if (isDemoMode) navigate(postLoginPath, { replace: true });
    } catch (err) {
      const { message, detail } = getAuthErrorDisplay(err);
      const detailText = detail ?? '';
      if (
        message.toLowerCase().includes('redirect_uri') ||
        detailText.toLowerCase().includes('redirect_uri')
      ) {
        setShowGoogleOAuthHint(true);
      }
      setError(message || 'שגיאה בהתחברות עם Google');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsConfirm(false);
    setLoading(true);
    try {
      const result = await signIn(email, password);
      if (!result.mfaRequired) navigate(postLoginPath, { replace: true });
    } catch (err) {
      const { message } = getAuthErrorDisplay(err);
      setError(message);
      if (
        err instanceof Error &&
        (err.message === 'EMAIL_NOT_CONFIRMED' ||
          err.message.toLowerCase().includes('email not confirmed'))
      ) {
        setNeedsConfirm(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirm = async () => {
    if (!email) return;
    setResendLoading(true);
    try {
      await resendConfirmationEmail(email);
      setError('נשלח מייל אימות חוזר. בדוק/י את תיבת הדואר (כולל ספאם).');
    } catch (err) {
      const { message } = getAuthErrorDisplay(err);
      setError(message);
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <AuthShell
      showGoogle
      googleLabel="המשך עם גוגל"
      googleLoading={googleLoading}
      onGoogleClick={handleGoogle}
      demoHint={
        isDemoMode
          ? 'מצב Demo — התחבר עם כל אימייל וסיסמה. admin@… → אדמין, buyer@… → קונה'
          : undefined
      }
    >
      <div className="rounded-2xl border border-border bg-card/80 p-6 shadow-xl backdrop-blur-sm">
        <h2 className="mb-6 text-center text-xl font-bold">התחברות</h2>

        {mfaPending ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError('');
              setLoading(true);
              void verifyMfaLogin(mfaCode)
                .then(() => navigate(postLoginPath, { replace: true }))
                .catch((err) => {
                  const { message } = getAuthErrorDisplay(err);
                  setError(message || 'הקוד שגוי או שפג תוקפו. נסו שוב.');
                })
                .finally(() => setLoading(false));
            }}
          >
            <p className="text-sm text-muted-foreground">הזינו את הקוד בן 6 הספרות מאפליקציית האימות.</p>
            <Input
              label="קוד אימות"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              required
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="h-12 w-full rounded-full text-base" disabled={loading}>
              {loading ? 'מאמת...' : 'אימות והמשך'}
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={() => void cancelMfaLogin()}>
              ביטול והתנתקות
            </Button>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label='דוא"ל'
            type="email"
            dir="ltr"
            className="pe-4 ps-10"
            autoComplete="email"
            placeholder="your@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            icon={<Mail className="h-4 w-4 text-primary/70" />}
          />

          <div className="space-y-1.5">
            <label className="text-sm font-medium">
              סיסמה <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 pe-10 ps-10 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              />
              <Lock className="pointer-events-none absolute inset-y-0 end-3 h-4 w-4 self-center text-primary/70" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 start-3 flex items-center text-muted-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <Link to="/forgot-password" className="text-primary hover:underline">
              שכחת סיסמה?
            </Link>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="rounded border-border"
              />
              זכור אותי
            </label>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {needsConfirm && email && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={resendLoading}
              onClick={() => void handleResendConfirm()}
            >
              {resendLoading ? 'שולח...' : 'שלח שוב מייל אימות'}
            </Button>
          )}

          <Button type="submit" className="h-12 w-full rounded-full text-base" disabled={loading}>
            {loading ? 'מתחבר...' : 'התחבר'}
          </Button>
        </form>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          אין לך חשבון?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            הירשם בחינם
          </Link>
        </p>
      </div>

      {showGoogleOAuthHint && <GoogleOAuthHint defaultOpen />}
    </AuthShell>
  );
}
