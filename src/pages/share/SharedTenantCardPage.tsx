import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Printer, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { TenantCardSnapshotView } from '../../components/property/TenantCardSnapshotView';
import { fetchSharedTenantCard } from '../../lib/services/tenantCardSharesService';
import { printTenantCard, type TenantCardSnapshot } from '../../lib/tenantCardSnapshot';
import { isTenantSecureShareEnabled } from '../../lib/productCapabilities';
import { useAuth } from '../../contexts/AuthContext';

export function SharedTenantCardPage() {
  const { token = '' } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [snapshot, setSnapshot] = useState<TenantCardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isTenantSecureShareEnabled()) {
      setError('הקישור אינו זמין');
      return;
    }
    fetchSharedTenantCard(token)
      .then((s) => {
        setSnapshot(s);
        setError(null);
      })
      .catch((e: Error & { code?: string }) => {
        setNeedsLogin(e.code === 'share_requires_recipient_login' && !user);
        setError(e.message);
      });
  }, [token, authLoading, user]);

  return (
    <div dir="rtl" className="min-h-screen bg-background px-4 py-10 text-foreground">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between">
          <Link to="/" className="text-lg font-bold text-primary">
            NexEstate
          </Link>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            שיתוף מאובטח
          </span>
        </header>
        {error ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center" data-testid="shared-tenant-error">
            <p className="font-medium">{error}</p>
            {needsLogin ? (
              <p className="mt-3 text-sm text-muted-foreground">
                <Link to="/login" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  התחברות
                </Link>{' '}
                ולאחר מכן רעננו עמוד זה.
              </p>
            ) : null}
          </div>
        ) : snapshot ? (
          <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <TenantCardSnapshotView snapshot={snapshot} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {snapshot.expires_at ? `הקישור בתוקף עד ${new Date(snapshot.expires_at).toLocaleString('he-IL')}` : null}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => printTenantCard(snapshot)}>
                <Printer className="h-4 w-4" />
                הדפסה / PDF
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">מידע פנימי בלבד — אינו מסמך רשמי. אין להעביר לגורמים שאינם מורשים.</p>
          </div>
        ) : (
          <p className="text-center text-muted-foreground">טוען…</p>
        )}
      </div>
    </div>
  );
}
