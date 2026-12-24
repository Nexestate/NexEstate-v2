import { useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { businessTodayYmd, formatBusinessDate } from '../../lib/datetimeIl';
import { isAiLeasePersistToDatabaseEnabled } from '../../lib/productCapabilities';
import {
  cancelFutureLease,
} from '../../lib/aiLease/futureLeaseActivation';
import { loadIsolatedAtomicState, saveIsolatedAtomicState } from '../../lib/aiLease/isolatedAtomicSave';
import {
  activateDueFutureLeasesOnServerIfPersistEnabled,
  cancelFutureLeaseOnServerIfPersistEnabled,
} from '../../lib/aiLease/futureLeaseServerActivation';
import type { Lease } from '../../types/domain';

export function FutureLeaseActions({
  leases,
  onChanged,
}: {
  leases: Lease[];
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const persistOn = isAiLeasePersistToDatabaseEnabled();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [liveCancelId, setLiveCancelId] = useState<string | null>(null);
  const [liveCancelReason, setLiveCancelReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const isolatedFuture = useMemo(() => {
    if (!user?.id) return [];
    return loadIsolatedAtomicState(user.id).leases.filter((row) => row.status === 'future');
  }, [user?.id, leases]);

  const today = businessTodayYmd();
  const liveFuture = leases.filter(
    (lease) => !lease.is_active && !lease.terminated_date && Boolean(lease.start_date && lease.start_date > today),
  );

  if (!user?.id || (isolatedFuture.length === 0 && liveFuture.length === 0)) return null;

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-border bg-card/60 p-4" data-testid="future-lease-actions">
      <h2 className="text-sm font-semibold">חוזים עתידיים</h2>
      <p className="text-xs text-muted-foreground">
        ביטול חוזה עתידי משאיר את החוזה הנוכחי ואת השוכר הקיים. הפעלה בשרת רצה רק אחרי אישור persist, לפי שעון Asia/Jerusalem,
        ואינה תלויה רק בפתיחת לוח הבקרה.
      </p>
      {liveFuture.map((lease) => (
        <div key={lease.id} className="space-y-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {lease.tenant_name} · יחידה {lease.unit_number ?? '—'} · תחולה {formatBusinessDate(lease.start_date)}
            </span>
            <span className="text-muted-foreground">
              {persistOn ? 'ממתין להפעלה בשרת' : 'מוצג מהמערכת. ביטול כתיבה לשרת כבוי כל עוד persist כבוי.'}
            </span>
          </div>
          {persistOn ? (
            liveCancelId === lease.id ? (
              <div className="space-y-2">
                <label className="block text-xs text-muted-foreground">
                  סיבת ביטול
                  <input
                    className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1 text-sm"
                    value={liveCancelReason}
                    onChange={(event) => setLiveCancelReason(event.target.value)}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      void cancelFutureLeaseOnServerIfPersistEnabled({
                        leaseId: lease.id,
                        reason: liveCancelReason,
                        approved: true,
                      }).then((result) => {
                        setMessage(result.saved ? 'החוזה העתידי בוטל. החוזה הנוכחי וההיסטוריה נשמרו.' : result.blockedReasonHe);
                        if (result.saved) {
                          setLiveCancelId(null);
                          setLiveCancelReason('');
                          onChanged?.();
                        }
                      });
                    }}
                  >
                    אשר ביטול בשרת
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setLiveCancelId(null)}>
                    חזרה
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => setLiveCancelId(lease.id)}>
                בטל חוזה עתידי
              </Button>
            )
          ) : null}
        </div>
      ))}
      {isolatedFuture.map((lease) => (
        <div key={lease.id} className="rounded-lg border border-dashed border-border px-3 py-2 text-sm">
          <p>
            סביבה מבודדת · תחולה {lease.start_date ? formatBusinessDate(lease.start_date) : '—'} · שכירות{' '}
            {lease.monthly_rent ?? 'חסר'}
          </p>
          {pendingId === lease.id ? (
            <div className="mt-2 space-y-2">
              <p>ביטול החוזה העתידי לא יחליף את השוכר הנוכחי ולא ימחק היסטוריה. החוזה העתידי יסומן כמבוטל במכשיר זה בלבד.</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const next = cancelFutureLease(loadIsolatedAtomicState(user.id), lease.id, {
                      actorUserId: user.id,
                      notes: 'ביטול חוזה עתידי באישור המשתמש',
                    });
                    saveIsolatedAtomicState(user.id, next);
                    setPendingId(null);
                    setMessage('החוזה העתידי בוטל בסביבה המבודדת. החוזים בשרת לא השתנו.');
                    onChanged?.();
                  }}
                >
                  אשר ביטול
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setPendingId(null)}>
                  חזרה
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setPendingId(lease.id)}>
              בטל חוזה עתידי
            </Button>
          )}
        </div>
      ))}
      {persistOn ? (
        <Button
          type="button"
          size="sm"
          onClick={() => {
            void activateDueFutureLeasesOnServerIfPersistEnabled(user.id).then((result) => {
              setMessage(
                result.blockedReasonHe ??
                  (result.activatedLeaseIds.length > 0
                    ? `הופעלו ${result.activatedLeaseIds.length} חוזים עתידיים בשרת.`
                    : 'אין חוזה עתידי שהגיע מועד התחולה שלו.'),
              );
              onChanged?.();
            });
          }}
        >
          הפעל חוזים עתידיים שהגיע מועדם
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">הפעלה בשרת כבויה עד אישור persist. אין מתזמן חדש בפרודקשן.</p>
      )}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </section>
  );
}
