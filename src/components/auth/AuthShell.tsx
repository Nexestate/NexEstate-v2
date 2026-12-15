import type { ReactNode } from 'react';
import { AppInstallBanner } from '../pwa/AppInstallBanner';
import { Logo } from '../layout/Logo';

interface AuthShellProps {
  children: ReactNode;
  showGoogle?: boolean;
  googleLabel?: string;
  googleLoading?: boolean;
  demoHint?: string;
  hideInstallBanner?: boolean;
  onGoogleClick?: () => void;
}

export function AuthShell({
  children,
  showGoogle = true,
  googleLabel = 'הירשם עם גוגל',
  googleLoading = false,
  demoHint,
  hideInstallBanner = false,
  onGoogleClick,
}: AuthShellProps) {
  return (
    <div
      className="flex min-h-[100dvh] flex-col items-center justify-center overflow-x-hidden bg-background px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:py-10"
      dir="rtl"
    >
      <div className="mb-6 w-full max-w-lg text-center sm:mb-8">
        <Logo size="lg" className="justify-center" />
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
          פלטפורמת הנדל״ן שלך — לחיפוש, פרסום וניהול נכסים במקום אחד.
        </p>
        {demoHint && (
          <p className="mx-auto mt-3 max-w-md rounded-xl bg-warning/10 px-4 py-2 text-xs text-warning">
            {demoHint}
          </p>
        )}
      </div>

      {showGoogle && (
        <>
          <button
            type="button"
            onClick={onGoogleClick}
            disabled={googleLoading}
            className="mb-6 flex h-12 w-full max-w-lg touch-manipulation items-center justify-center gap-3 rounded-full border border-white/10 bg-white text-sm font-medium text-gray-900 shadow-lg transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            {googleLoading ? 'מעביר לגוגל...' : googleLabel}
          </button>

          <div className="relative mb-6 w-full max-w-lg">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-background px-3 text-muted-foreground">או</span>
            </div>
          </div>
        </>
      )}

      <div className="w-full max-w-lg">{children}</div>

      {!hideInstallBanner && (
        <div className="mt-6 flex w-full justify-center">
          <AppInstallBanner />
        </div>
      )}
    </div>
  );
}
