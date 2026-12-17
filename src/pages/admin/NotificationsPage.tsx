import {
  AlertCircle,
  Bell,
  Check,
  Inbox,
  LifeBuoy,
  Shield,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ForwardLinkText } from '../../components/ui/ForwardLinkText';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Tabs } from '../../components/ui/Tabs';
import { useAuth } from '../../contexts/AuthContext';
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
  if (href.startsWith('http://') || href.startsWith('https://')) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex text-sm text-primary hover:underline"
      >
        <ForwardLinkText>{label}</ForwardLinkText>
      </a>
    );
  }
  return (
    <Link to={href} className="mt-2 inline-flex text-sm text-primary hover:underline">
      <ForwardLinkText>{label}</ForwardLinkText>
    </Link>
  );
}

export function AdminNotificationsPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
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
    if (filter === 'unread') return list.filter((n) => !n.is_read);
    return list;
  }, [filter, list]);

  const handleRead = async (n: AppNotification) => {
    await markNotificationRead(n.id);
    setData((notifications ?? []).map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
  };

  const handleMarkAll = async () => {
    if (user?.id) await markAllNotificationsRead(user.id);
    setData((notifications ?? []).map((x) => ({ ...x, is_read: true })));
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
          <Tabs
            tabs={[
              { id: 'all', label: 'הכל', count: list.length },
              { id: 'unread', label: 'לא נקראו', count: unread },
            ]}
            active={filter}
            onChange={(id) => setFilter(id as 'all' | 'unread')}
          />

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
                          </div>
                          <p className="font-medium">{n.title}</p>
                          <p className="text-sm text-muted-foreground">{n.message}</p>
                          {n.link ? <NotificationLink href={n.link} /> : null}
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