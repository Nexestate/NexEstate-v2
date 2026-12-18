import {
  AlertCircle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Inbox,
  LifeBuoy,
  Shield,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FilterBar } from '../../components/ui/FilterBar';
import { ForwardLinkText } from '../../components/ui/ForwardLinkText';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Tabs } from '../../components/ui/Tabs';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatNotificationForViewer,
  NOTIFICATION_SEVERITY_KIND,
  resolveSafeNotificationLink,
} from '../../lib/notifications';
import {
  NOTIFICATION_EVENT_FAMILY_LABELS,
  notificationEventFamily,
  type NotificationEventFamily,
} from '../../lib/notifications/eventFamilies';
import {
  loadExtendedNotificationPrefs,
  type ExtendedNotificationPrefs,
} from '../../lib/notifications/preferences';
import {
  loadNotificationPreferencesForUser,
  saveNotificationPreferencesForUser,
} from '../../lib/services/notificationPreferencesService';
import { useNotificationsListRefresh } from '../../hooks/useRealtimeNotifications';
import { useAsyncData } from '../../hooks/useAsyncData';
import {
  fetchNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  uniqueNotificationsById,
} from '../../lib/services';
import type { AppNotification, NotificationSeverity } from '../../types/domain';
import { cn } from '../../lib/utils';

const TYPE_ICONS: Record<string, typeof Bell> = {
  support: LifeBuoy,
  inquiry: Inbox,
  system: Shield,
  user: User,
  alert: AlertCircle,
};

const SEVERITY_STYLES: Record<NotificationSeverity, string> = {
  critical: 'border-destructive/30 bg-destructive/5',
  warning: 'border-warning/30 bg-warning/5',
  info: 'border-primary/30 bg-primary/5',
};

const SEVERITY_BADGE: Record<
  NotificationSeverity,
  { label: string; variant: 'destructive' | 'warning' | 'primary' }
> = {
  critical: { label: 'קריטי', variant: 'destructive' },
  warning: { label: 'אזהרה', variant: 'warning' },
  info: { label: 'מידע', variant: 'primary' },
};

const SEVERITY_KIND_BADGE: Record<
  string,
  { label: string; variant: 'primary' | 'destructive' | 'warning' }
> = {
  [NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE]: {
    label: 'תחזוקה מתוכננת',
    variant: 'primary',
  },
  [NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE]: {
    label: 'תקלה בלתי צפויה',
    variant: 'destructive',
  },
};

const FAMILY_OPTIONS: Array<{ id: 'all' | NotificationEventFamily; label: string }> = [
  { id: 'all', label: 'כל המשפחות' },
  ...(
    Object.entries(NOTIFICATION_EVENT_FAMILY_LABELS) as Array<[NotificationEventFamily, string]>
  ).map(([id, label]) => ({ id, label })),
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'לפני פחות משעה';
  if (hours < 24) return `לפני ${hours} שעות`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'לפני יום' : `לפני ${days} ימים`;
}

function NotificationLink({ href }: { href: string }) {
  const label = 'מעבר לפרטים';
  const safe = resolveSafeNotificationLink(href, '/admin/notifications');
  if (!safe) return null;
  if (safe.startsWith('http://') || safe.startsWith('https://')) {
    return (
      <a
        href={safe}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex text-sm text-primary hover:underline"
      >
        <ForwardLinkText>{label}</ForwardLinkText>
      </a>
    );
  }
  return (
    <Link to={safe} className="mt-2 inline-flex text-sm text-primary hover:underline">
      <ForwardLinkText>{label}</ForwardLinkText>
    </Link>
  );
}

const EXTENDED_PREF_TOGGLES: Array<{
  key: keyof Pick<
    ExtendedNotificationPrefs,
    | 'platformAlerts'
    | 'inquiryAlerts'
    | 'supportAlerts'
    | 'paymentAlerts'
    | 'maintenanceAlerts'
    | 'systemAlerts'
  >;
  label: string;
  desc: string;
}> = [
  { key: 'inquiryAlerts', label: 'פניות חדשות מהאתר', desc: 'התראות על פניות ציבוריות' },
  { key: 'supportAlerts', label: 'תמיכה ותשובות נכנסות', desc: 'עדכוני שרשור תמיכה' },
  { key: 'platformAlerts', label: 'כשלי משלוח ומערכת', desc: 'כשל מייל, אירועי פלטפורמה' },
  { key: 'paymentAlerts', label: 'גבייה וחובות', desc: 'תשלומים באיחור והסלמות' },
  { key: 'maintenanceAlerts', label: 'תחזוקה נכסים', desc: 'בקשות תחזוקה בשטח' },
  { key: 'systemAlerts', label: 'תחזוקת מערכת', desc: 'חלונות תחזוקה ותקלות שירות' },
];

export function AdminNotificationsPage() {
  const { user } = useAuth();
  const viewerRole = user?.role;
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | NotificationSeverity>('all');
  const [familyFilter, setFamilyFilter] = useState<'all' | NotificationEventFamily>('all');
  const [search, setSearch] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<ExtendedNotificationPrefs>(() => loadExtendedNotificationPrefs());
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    void loadNotificationPreferencesForUser(user.id)
      .then(setPrefs)
      .catch((err: unknown) => {
        setPrefsError(err instanceof Error ? err.message : 'טעינת העדפות נכשלה');
      });
  }, [user?.id]);

  const { data: notifications, loading, error, setData, reload } = useAsyncData(
    () => fetchNotifications(user?.id),
    [user?.id],
  );

  useNotificationsListRefresh(user?.id, reload);

  const list = useMemo(
    () => uniqueNotificationsById(notifications ?? []),
    [notifications],
  );
  const unread = getUnreadCount(list);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((n) => {
      if (filter === 'unread' && n.is_read) return false;
      const severity = n.severity ?? 'info';
      if (severityFilter !== 'all' && severity !== severityFilter) return false;
      if (familyFilter !== 'all' && notificationEventFamily(n) !== familyFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (n.event_type?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [filter, severityFilter, familyFilter, search, list]);

  const handleRead = async (n: AppNotification) => {
    await markNotificationRead(n.id);
    setData((notifications ?? []).map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
  };

  const handleMarkAll = async () => {
    if (user?.id) await markAllNotificationsRead(user.id);
    setData((notifications ?? []).map((x) => ({ ...x, is_read: true })));
  };

  const handleSavePrefs = () => {
    setPrefsError(null);
    void saveNotificationPreferencesForUser(user?.id, prefs)
      .then(() => {
        setPrefsSaved(true);
        window.setTimeout(() => setPrefsSaved(false), 2000);
      })
      .catch((err: unknown) => {
        setPrefsError(err instanceof Error ? err.message : 'שמירת העדפות נכשלה');
      });
  };

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="מרכז התראות"
        description="עדכוני פלטפורמה, פניות תמיכה ואירועי מערכת — לפי המשתמש המחובר"
        action={
          unread > 0 ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant="destructive">{unread} חדשות</Badge>
              <Button variant="outline" size="sm" onClick={() => void handleMarkAll()}>
                <Check className="h-4 w-4" />
                סמן הכל כנקרא
              </Button>
            </div>
          ) : undefined
        }
      />

      {error && (
        <EmptyState
          icon={AlertCircle}
          title="שגיאה בטעינת התראות"
          description={error}
          actionLabel="נסה שוב"
          onAction={reload}
        />
      )}

      {!error && (
        <>
          <Card>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start"
              onClick={() => setPrefsOpen((o) => !o)}
            >
              <span className="font-medium">העדפות התראות (מכשיר זה)</span>
              {prefsOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
            </button>
            {prefsOpen && (
              <CardContent className="space-y-3 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  ההעדפות נשמרות בשרת וחלות על התראות פנימיות. מיילים חיצוניים נשארים כבויים.
                </p>
                {prefsError ? <p className="text-sm text-destructive">{prefsError}</p> : null}
                {EXTENDED_PREF_TOGGLES.map(({ key, label, desc }) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3"
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={prefs[key]}
                      onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                    />
                    <div>
                      <p className="font-medium">{label}</p>
                      <p className="text-sm text-muted-foreground">{desc}</p>
                    </div>
                  </label>
                ))}
                <Button size="sm" onClick={handleSavePrefs}>
                  {prefsSaved ? 'נשמר!' : 'שמור העדפות'}
                </Button>
              </CardContent>
            )}
          </Card>

          <Tabs
            tabs={[
              { id: 'all', label: 'הכל', count: list.length },
              { id: 'unread', label: 'לא נקראו', count: unread },
            ]}
            active={filter}
            onChange={(id) => setFilter(id as 'all' | 'unread')}
          />

          <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש בכותרת או בתוכן…">
            <select
              className="min-h-11 rounded-lg border border-border bg-background px-3 text-sm touch-manipulation"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
              aria-label="סינון לפי חומרה"
            >
              <option value="all">כל החומרות</option>
              <option value="critical">קריטי</option>
              <option value="warning">אזהרה</option>
              <option value="info">מידע</option>
            </select>
            <select
              className="min-h-11 max-w-[12rem] rounded-lg border border-border bg-background px-3 text-sm touch-manipulation"
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value as typeof familyFilter)}
              aria-label="סינון לפי משפחת אירוע"
            >
              {FAMILY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </FilterBar>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={filter === 'unread' ? 'אין התראות שלא נקראו' : 'אין התראות'}
              description={
                filter === 'unread'
                  ? 'כל ההתראות סומנו כנקראו.'
                  : 'כשיווצרו אירועי מערכת או פניות חדשות — הן יופיעו כאן.'
              }
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((n) => {
                const Icon = TYPE_ICONS[n.type] ?? Bell;
                const severity = n.severity ?? 'info';
                const severityMeta = SEVERITY_BADGE[severity];
                const severityKindMeta = n.severity_kind
                  ? SEVERITY_KIND_BADGE[n.severity_kind]
                  : undefined;
                const display = formatNotificationForViewer(
                  {
                    title: n.title,
                    message: n.message,
                    technicalDetail: n.technical_detail,
                    eventType: n.event_type,
                    severityKind: n.severity_kind,
                  },
                  viewerRole,
                );
                const safeLink = n.link
                  ? resolveSafeNotificationLink(n.link, '/admin/notifications')
                  : undefined;
                return (
                  <div
                    key={n.id}
                    className={cn(
                      'flex gap-4 rounded-xl border p-4 transition-colors',
                      SEVERITY_STYLES[severity],
                      !n.is_read && 'ring-1 ring-primary/20',
                    )}
                  >
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {!n.is_read && (
                              <Badge variant="destructive" className="text-[10px]">
                                חדש
                              </Badge>
                            )}
                            <Badge variant={severityMeta.variant} className="text-[10px]">
                              {severityMeta.label}
                            </Badge>
                            {severityKindMeta ? (
                              <Badge variant={severityKindMeta.variant} className="text-[10px]">
                                {severityKindMeta.label}
                              </Badge>
                            ) : null}
                            {display.severityKind &&
                            !severityKindMeta &&
                            display.severityKind !== NOTIFICATION_SEVERITY_KIND.OPERATIONAL ? (
                              <Badge variant="warning" className="text-[10px]">
                                {SEVERITY_KIND_BADGE[display.severityKind]?.label ??
                                  display.severityKind}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="font-medium">{display.title}</p>
                          <p className="text-sm text-muted-foreground">{display.message}</p>
                          {display.technicalDetail ? (
                            <p className="mt-1 font-mono text-xs text-muted-foreground/80">
                              {display.technicalDetail}
                            </p>
                          ) : null}
                          {safeLink ? <NotificationLink href={safeLink} /> : null}
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {timeAgo(n.created_at)}
                        </span>
                      </div>
                    </div>
                    {!n.is_read && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="סמן כנקרא"
                        onClick={() => void handleRead(n)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}