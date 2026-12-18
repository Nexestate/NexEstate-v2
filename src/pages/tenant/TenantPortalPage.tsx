import { FileText, Inbox, ScrollText, Wrench } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isTenantOutboundEmailUiEnabled } from '../../lib/productCapabilities';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import {
  createTenantServiceRequest,
  fetchServiceRequestsForTenantViewer,
  isServiceRequestsModuleAvailable,
} from '../../lib/services/serviceRequestsService';
import { loadTenantPortalSnapshot, type TenantPortalSnapshot } from '../../lib/services/tenantPortalService';
import { formatBusinessDateTime } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';

const fmtDate = (iso: string) => formatBusinessDateTime(iso);

function serviceRequestStatusHe(status: string): string {
  if (status === 'open') return 'פתוחה';
  if (status === 'assigned' || status === 'scheduled') return 'בטיפול';
  if (status === 'done') return 'הושלמה';
  if (status === 'cancelled') return 'בוטלה';
  return status;
}

export function TenantPortalPage() {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<TenantPortalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serviceRequestsEnabled, setServiceRequestsEnabled] = useState(false);
  const [requestNotes, setRequestNotes] = useState('');
  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [tenantRequests, setTenantRequests] = useState<
    Awaited<ReturnType<typeof fetchServiceRequestsForTenantViewer>>
  >([]);

  useSetPageHeader(
    'פורטל השוכר',
    snapshot?.context ? 'נתונים מהמערכת' : isDemoMode() ? 'קריאה בלבד — נתוני דמו' : 'אין שוכר משויך לפרופיל',
  );

  const reload = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [portal, moduleOk] = await Promise.all([
        loadTenantPortalSnapshot({ profileEmail: user.email, profileName: user.full_name ?? 'שוכר' }),
        isServiceRequestsModuleAvailable(),
      ]);
      setSnapshot(portal);
      setServiceRequestsEnabled(moduleOk && portal.context != null);
      if (portal.context && moduleOk) {
        const rows = await fetchServiceRequestsForTenantViewer({
          profileEmail: user.email,
          viewerUserId: user.id,
          tenantRows: portal.context.tenantIds.map((id) => ({ id, email: user.email })),
          allowedTenantIds: portal.context.tenantIds,
        });
        setTenantRequests(rows);
      } else {
        setTenantRequests([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'טעינת הפורטל נכשלה');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function submitServiceRequest() {
    if (!user?.id || !snapshot?.context?.primaryTenantId || !snapshot.context.propertyId) return;
    const notes = requestNotes.trim();
    if (!notes) return;
    setSubmitState('submitting');
    try {
      const row = await createTenantServiceRequest({
        userId: user.id,
        profileEmail: user.email,
        propertyId: snapshot.context.propertyId,
        unitId: snapshot.context.unitId,
        tenantId: snapshot.context.primaryTenantId,
        notes,
      });
      if (!row) {
        setSubmitState('error');
        return;
      }
      setRequestNotes('');
      setSubmitState('done');
      await reload();
    } catch {
      setSubmitState('error');
    }
  }

  if (loading && !snapshot) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" dir="rtl">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6" dir="rtl">
        <EmptyState icon={Inbox} title="לא ניתן לטעון את פורטל השוכר" description={loadError} />
      </div>
    );
  }

  const profileLabel = snapshot?.profileLabel ?? 'שוכר';
  const lease = snapshot?.lease;
  const leases = snapshot?.leases?.length ? snapshot.leases : lease ? [lease] : [];
  const inbox = snapshot?.messages ?? [];
  const documents = snapshot?.documents ?? [];
  const liveMessages = snapshot?.messageSource === 'live';
  const liveDocs = snapshot?.documentSource === 'live';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 pb-16" dir="rtl" data-testid="tenant-portal-page">
      <h1 className="text-2xl font-bold">פורטל השוכר</h1>
      <p className="rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3 text-sm text-meta">
        פורטל שוכר
        {isTenantOutboundEmailUiEnabled() ? '' : ' (מייל כבוי במוצר)'} ·{' '}
        {snapshot?.context
          ? 'מוצגים רק נתוני השוכר המשויך לחשבון המאומת.'
          : isDemoMode()
            ? 'מצב הדגמה — אין חיבור למערכת חיה.'
            : snapshot?.identityMessage ||
              'לא נמצא שיוך שוכר מאומת לחשבון. פנו למנהל הנכס.'}
      </p>

      {snapshot?.unmatched && !isDemoMode() ? (
        <EmptyState
          icon={Inbox}
          title="אין נתוני שוכר להצגה"
          description={
            snapshot.identityMessage ||
            'החשבון אינו משויך לרשומת שוכר מאומתת. לא יוצגו נתונים של משתמשים אחרים.'
          }
        />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{profileLabel}</CardTitle>
          <p className="text-meta text-sm">{snapshot?.managerLabel}</p>
        </CardHeader>
      </Card>

      {leases.length > 0 ? (
        leases.map((row) => (
        <Card key={`${row.propertyTitle}-${row.unitLabel}-${row.endsAt}`}>
          <CardHeader className="flex flex-row items-center gap-2">
            <ScrollText className="h-5 w-5 text-primary" />
            <CardTitle>{row.status === 'ended' ? 'חוזה שהסתיים' : 'החוזה שלי'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-meta">נכס: </span>
              {row.propertyTitle} · {row.unitLabel}
            </p>
            <p>
              <span className="text-meta">שכירות חודשית: </span>
              {formatCurrency(row.monthlyRent)}
            </p>
            <p>
              <span className="text-meta">סיום חוזה: </span>
              {fmtDate(row.endsAt)}
            </p>
            <Badge variant={row.status === 'active' ? 'success' : 'warning'}>
              {row.status === 'active' ? 'פעיל' : row.status === 'ended' ? 'הסתיים' : 'מסתיים בקרוב'}
            </Badge>
          </CardContent>
        </Card>
        ))
      ) : snapshot?.context ? (
        <EmptyState icon={ScrollText} title="אין חוזה פעיל" description="לא נמצא חוזה משויך לשוכר זה." />
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Wrench className="h-5 w-5 text-primary" />
          <CardTitle>קריאת שירות</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {serviceRequestsEnabled ? (
            <>
              <label className="block text-sm">
                <span className="text-meta">תיאור התקלה</span>
                <textarea
                  className="mt-1 w-full min-h-24 rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  value={requestNotes}
                  onChange={(e) => setRequestNotes(e.target.value)}
                  placeholder="תארו את הבעיה בנכס…"
                  data-testid="tenant-service-request-notes"
                />
              </label>
              <Button
                type="button"
                size="sm"
                disabled={!requestNotes.trim() || submitState === 'submitting'}
                onClick={() => void submitServiceRequest()}
                data-testid="tenant-service-request-submit"
              >
                שליחת קריאה
              </Button>
              {submitState === 'done' ? (
                <p className="text-sm text-success">הקריאה נשמרה במערכת.</p>
              ) : null}
              {submitState === 'error' ? (
                <p className="text-sm text-destructive">שמירה נכשלה — נסו שוב או פנו למנהל.</p>
              ) : null}
            </>
          ) : (
            <p className="text-meta text-sm">
              {snapshot?.context
                ? 'מודול קריאות השירות אינו זמין כרגע.'
                : 'פתיחת קריאה זמינה רק לשוכר המשויך לפרופיל.'}
            </p>
          )}
          {tenantRequests.length > 0 ? (
            <ul className="space-y-2 pt-2">
              {tenantRequests.map((req) => (
                <li key={req.id} className="rounded-lg border border-border/80 px-3 py-2 text-sm">
                  <p className="font-medium">{(req.notes ?? '').split('\n')[0] || 'קריאת שירות'}</p>
                  <p className="text-meta text-xs">
                    {fmtDate(req.created_at)} · {serviceRequestStatusHe(req.status)}
                  </p>
                </li>
              ))}
            </ul>
          ) : snapshot?.context && serviceRequestsEnabled ? (
            <p className="text-meta text-sm">אין קריאות שירות פתוחות.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Inbox className="h-5 w-5 text-primary" />
          <CardTitle>הודעות{liveMessages ? '' : snapshot?.messageSource === 'demo' ? ' (דמו)' : ''}</CardTitle>
        </CardHeader>
        <CardContent>
          {inbox.length === 0 ? (
            <p className="text-meta text-sm">אין הודעות להצגה.</p>
          ) : (
            <ul className="space-y-3">
              {inbox.map((msg) => (
                <li key={msg.id} className="rounded-xl border border-border px-4 py-3">
                  <p className="font-medium">{msg.subject}</p>
                  <p className="text-meta text-xs">{fmtDate(msg.sentAt)} · באפליקציה</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{msg.body}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          <CardTitle>מסמכים{liveDocs ? '' : snapshot?.documentSource === 'demo' ? ' (דמו)' : ''}</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-meta text-sm">אין מסמכים להצגה.</p>
          ) : (
            <ul className="space-y-2">
              {documents.map((doc) => (
                <li
                  key={doc.label}
                  className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2 text-sm"
                >
                  <span>{doc.label}</span>
                  <Badge variant={doc.status === 'uploaded' ? 'success' : 'outline'}>
                    {doc.status === 'uploaded' ? 'קיים' : 'חסר'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="text-meta mt-3 text-xs">העלאה ועריכה זמינות למנהל בדשבורד הנכס בלבד.</p>
        </CardContent>
      </Card>

      <Link to="/broker" className="text-sm text-primary hover:underline">
        חזרה לממשק הניהול
      </Link>
    </div>
  );
}
