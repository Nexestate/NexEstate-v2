import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Inbox,
  LifeBuoy,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupportDetailPanel } from '../../components/admin/SupportDetailPanel';
import { useAuth } from '../../contexts/AuthContext';
import { emitInquiryEmailDeliveryFailedInApp } from '../../lib/notifications/emitInApp';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { SlidePanel } from '../../components/ui/SlidePanel';
import {
  inquiryTypeLabel,
  retryOutcomeMessage,
  shouldShowEmailRetry,
} from '../../lib/publicInquiryLabels';
import {
  computeSupportCounts,
  filterSupportItems,
  formatSupportDateTime,
  mapInquiryToUnified,
  mapTicketToUnified,
  paginateSupportItems,
  SUPPORT_PAGE_SIZE,
  type SupportBucket,
  type SupportSortKey,
  type SupportViewMode,
  type UnifiedSupportItem,
} from '../../lib/supportCenter';
import {
  fetchAdminPublicSiteInquiries,
  retryPublicInquiryEmailNotify,
  updateAdminPublicSiteInquiryStatus,
  type PublicSiteInquiry,
} from '../../lib/services/publicSiteInquiryService';
import {
  appendSupportTicketMessage,
  fetchAdminSupportTickets,
  fetchSupportTicketMessages,
  updateSupportTicketStatus,
  type SupportTicket,
  type SupportTicketMessage,
  type SupportTicketStatus,
} from '../../lib/services/supportTicketsService';
import {
  fetchSupportOutboundReplies,
  type SupportOutboundReply,
} from '../../lib/services/supportReplyService';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { cn } from '../../lib/utils';

const PRIORITY_LABELS = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' } as const;

type Flash = { tone: 'success' | 'warning' | 'error' | 'info'; text: string };
type InquiryAction = 'status' | 'retry';

function useIsDesktopSplit() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return desktop;
}

function SupportListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="טוען פניות">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

function emailChannelFailed(status: string | null | undefined): boolean {
  return status === 'failed' || status === 'skipped_no_provider' || status === 'skipped_no_recipient';
}

export function AdminSupportPage() {
  const { user } = useAuth();
  const isDesktop = useIsDesktopSplit();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [view, setView] = useState<SupportViewMode>('all');
  const [bucket, setBucket] = useState<'all' | SupportBucket>('all');
  const [sort, setSort] = useState<SupportSortKey>('newest');
  const [page, setPage] = useState(1);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [publicInquiries, setPublicInquiries] = useState<PublicSiteInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [staffReply, setStaffReply] = useState('');
  const [thread, setThread] = useState<SupportTicketMessage[]>([]);
  const [outboundReplies, setOutboundReplies] = useState<SupportOutboundReply[]>([]);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [detailFlash, setDetailFlash] = useState<Flash | null>(null);

  const [busyById, setBusyById] = useState<Record<string, InquiryAction>>({});
  const busyRef = useRef<Record<string, InquiryAction>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced, view, bucket, sort]);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError('');
    try {
      const [t, pub] = await Promise.all([
        fetchAdminSupportTickets(),
        fetchAdminPublicSiteInquiries().catch(() => [] as PublicSiteInquiry[]),
      ]);
      setTickets(t);
      setPublicInquiries(pub);
    } catch (err) {
      setError(
        err instanceof ServiceError
          ? err.message
          : 'לא הצלחנו לטעון פניות. נסו לרענן את העמוד.',
      );
      if (!opts?.quiet) {
        setTickets([]);
        setPublicInquiries([]);
      }
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unified = useMemo(() => {
    const fromTickets = tickets.map(mapTicketToUnified);
    const fromInquiries = publicInquiries.map((inq) =>
      mapInquiryToUnified(inq, inquiryTypeLabel(inq.inquiry_type)),
    );
    return [...fromTickets, ...fromInquiries];
  }, [tickets, publicInquiries]);

  const counts = useMemo(
    () =>
      computeSupportCounts(unified, {
        ticketRawCount: tickets.length,
        inquiryRawCount: publicInquiries.length,
      }),
    [unified, tickets.length, publicInquiries.length],
  );

  const filtered = useMemo(
    () =>
      filterSupportItems(unified, {
        view,
        query: debounced,
        bucket,
        sort,
      }),
    [unified, view, debounced, bucket, sort],
  );

  const paged = useMemo(
    () => paginateSupportItems(filtered, page, SUPPORT_PAGE_SIZE),
    [filtered, page],
  );

  const selected = useMemo(
    () => (selectedKey ? unified.find((i) => i.key === selectedKey) ?? null : null),
    [selectedKey, unified],
  );

  const openItem = async (item: UnifiedSupportItem) => {
    setSelectedKey(item.key);
    setDetailFlash(null);
    setStaffReply('');
    setOutboundReplies([]);
    if (item.source === 'registered' && item.ticket) {
      setAdminNotes(item.ticket.admin_notes ?? '');
      try {
        setThread(await fetchSupportTicketMessages(item.ticket.id));
      } catch {
        setThread([]);
      }
      try {
        setOutboundReplies(
          await fetchSupportOutboundReplies({ source: 'registered', ticketId: item.ticket.id }),
        );
      } catch {
        setOutboundReplies([]);
      }
    } else {
      setAdminNotes('');
      setThread([]);
      if (item.source === 'public' && item.inquiry) {
        try {
          setOutboundReplies(
            await fetchSupportOutboundReplies({ source: 'public', inquiryId: item.inquiry.id }),
          );
        } catch {
          setOutboundReplies([]);
        }
      }
    }
  };

  const closeDetail = () => {
    setSelectedKey(null);
    setDetailFlash(null);
    setStaffReply('');
    setThread([]);
    setOutboundReplies([]);
  };

  const captureMainScrollTop = () => {
    const main = document.querySelector(
      'main.overflow-y-auto, main[class*="overflow-y-auto"]',
    ) as HTMLElement | null;
    return { el: main, top: main?.scrollTop ?? window.scrollY };
  };

  const restoreMainScrollTop = (el: HTMLElement | null, top: number) => {
    requestAnimationFrame(() => {
      if (el) el.scrollTop = top;
      else window.scrollTo({ top });
    });
  };

  const tryLockRow = (id: string, action: InquiryAction): boolean => {
    if (busyRef.current[id]) return false;
    busyRef.current = { ...busyRef.current, [id]: action };
    setBusyById({ ...busyRef.current });
    return true;
  };

  const unlockRow = (id: string) => {
    const next = { ...busyRef.current };
    delete next[id];
    busyRef.current = next;
    setBusyById(next);
  };

  const saveTicket = async (status?: SupportTicketStatus) => {
    if (!selected?.ticket) return;
    if (ticketBusy) return;
    const { el, top } = captureMainScrollTop();
    setTicketBusy(true);
    setDetailFlash(null);
    const ticketId = selected.ticket.id;
    const selectedKeySnapshot = selected.key;
    try {
      await updateSupportTicketStatus(ticketId, {
        status: status ?? selected.ticket.status,
        admin_notes: adminNotes.trim() || null,
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                status: status ?? t.status,
                admin_notes: adminNotes.trim() || null,
                updated_at: new Date().toISOString(),
              }
            : t,
        ),
      );
      setDetailFlash({ tone: 'success', text: 'הפנייה עודכנה בהצלחה.' });
      setSelectedKey(selectedKeySnapshot);
      if (Object.keys(busyRef.current).length === 0) {
        void load({ quiet: true });
      }
    } catch (err) {
      setDetailFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בשמירת הפנייה.',
      });
    } finally {
      setTicketBusy(false);
      restoreMainScrollTop(el, top);
    }
  };

  const sendThreadReply = async () => {
    if (!selected?.ticket || !staffReply.trim() || ticketBusy) return;
    setTicketBusy(true);
    setDetailFlash(null);
    try {
      await appendSupportTicketMessage(selected.ticket.id, staffReply, true);
      setStaffReply('');
      setThread(await fetchSupportTicketMessages(selected.ticket.id));
      setDetailFlash({ tone: 'success', text: 'התשובה נשמרה בשרשור.' });
    } catch (err) {
      setDetailFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בשליחת התשובה.',
      });
    } finally {
      setTicketBusy(false);
    }
  };

  const updateInquiryStatus = async (row: PublicSiteInquiry, st: PublicSiteInquiry['status']) => {
    if (!tryLockRow(row.id, 'status')) return;
    const { el, top } = captureMainScrollTop();
    try {
      await updateAdminPublicSiteInquiryStatus(row.id, st);
      setPublicInquiries((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: st } : r)));
      setDetailFlash({ tone: 'success', text: 'סטטוס הפנייה עודכן.' });
    } catch (err) {
      setDetailFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בעדכון סטטוס.',
      });
    } finally {
      unlockRow(row.id);
      restoreMainScrollTop(el, top);
      if (Object.keys(busyRef.current).length === 0) {
        void load({ quiet: true });
      }
    }
  };

  const maybeEmitInquiryDeliveryFailure = async (
    row: PublicSiteInquiry,
    visitorStatus?: string | null,
    adminStatus?: string | null,
  ) => {
    const visitor = visitorStatus ?? row.visitor_email_status;
    const admin = adminStatus ?? row.admin_email_status;
    if (!user?.id || (!emailChannelFailed(visitor) && !emailChannelFailed(admin))) return;
    try {
      await emitInquiryEmailDeliveryFailedInApp({
        recipientUserId: user.id,
        viewerRole: user.role,
        inquiryId: row.id,
        subject: row.subject,
        visitorStatus: visitor,
        adminStatus: admin,
      });
    } catch {
      /* in-app notify is best-effort */
    }
  };

  const retryInquiryEmail = async (row: PublicSiteInquiry) => {
    if (busyRef.current[row.id]) return;
    const confirmed = window.confirm(
      'לבצע שליחה חוזרת של מיילי הפנייה?\nיישלח מחדש רק לערוץ שטרם הועבר לשליחה בהצלחה.',
    );
    if (!confirmed) return;
    if (!tryLockRow(row.id, 'retry')) return;

    const { el, top } = captureMainScrollTop();
    try {
      const result = await retryPublicInquiryEmailNotify(row.id);
      const msg = retryOutcomeMessage(result.outcome, result.channels);
      setDetailFlash({ tone: msg.tone, text: msg.text });
      const visitorStatus = result.visitorEmailStatus ?? row.visitor_email_status;
      const adminStatus = result.adminEmailStatus ?? row.admin_email_status;
      setPublicInquiries((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                visitor_email_status: visitorStatus,
                admin_email_status: adminStatus,
              }
            : r,
        ),
      );
      await maybeEmitInquiryDeliveryFailure(row, visitorStatus, adminStatus);
    } catch (err) {
      setDetailFlash({
        tone: 'error',
        text:
          err instanceof ServiceError
            ? err.message
            : 'לא הצלחנו לשלוח את המייל. ניתן לנסות שוב.',
      });
      await maybeEmitInquiryDeliveryFailure(row);
    } finally {
      unlockRow(row.id);
      restoreMainScrollTop(el, top);
      if (Object.keys(busyRef.current).length === 0) {
        void load({ quiet: true }).then(() => restoreMainScrollTop(el, top));
      }
    }
  };

  const appendThreadThenEmail = async (body: string): Promise<string | null> => {
    if (!selected?.ticket) return null;
    const id = await appendSupportTicketMessage(selected.ticket.id, body, true);
    setStaffReply('');
    setThread(await fetchSupportTicketMessages(selected.ticket.id));
    return id;
  };

  const detailNode =
    selected != null ? (
      <SupportDetailPanel
        item={selected}
        thread={thread}
        outboundReplies={outboundReplies}
        onOutboundRepliesChange={setOutboundReplies}
        adminNotes={adminNotes}
        onAdminNotesChange={setAdminNotes}
        staffReply={staffReply}
        onStaffReplyChange={setStaffReply}
        flash={detailFlash}
        onFlash={setDetailFlash}
        ticketBusy={ticketBusy}
        inquiryBusy={selected.source === 'public' ? busyById[selected.id] ?? null : null}
        onSaveTicket={saveTicket}
        onSendThreadReply={sendThreadReply}
        onUpdateInquiryStatus={(st) => {
          if (selected.inquiry) void updateInquiryStatus(selected.inquiry, st);
        }}
        onRetryInquiry={() => {
          if (selected.inquiry) void retryInquiryEmail(selected.inquiry);
        }}
        appendThreadThenEmail={appendThreadThenEmail}
      />
    ) : null;

  const viewTabs: { id: SupportViewMode; label: string }[] = [
    { id: 'all', label: 'כל הפניות' },
    { id: 'public', label: 'פניות ציבוריות' },
    { id: 'registered', label: 'משתמשים רשומים' },
  ];

  const bucketTabs: { id: 'all' | SupportBucket; label: string }[] = [
    { id: 'all', label: 'הכל' },
    { id: 'new', label: 'חדשות' },
    { id: 'active', label: 'בטיפול' },
    { id: 'done', label: 'שטופלו' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="פניות ותמיכה"
        description={
          counts.possiblyTruncated
            ? `מוצגות עד ${counts.total} פניות מהמקורות הזמינים (ייתכן שיש עוד).`
            : `${counts.total} פניות במערכת`
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'סה״כ פניות', value: counts.total, icon: Inbox, color: 'text-primary' },
          { label: 'פניות חדשות', value: counts.new, icon: AlertCircle, color: 'text-destructive' },
          { label: 'פניות בטיפול', value: counts.active, icon: Clock3, color: 'text-warning' },
          { label: 'פניות שטופלו', value: counts.done, icon: CheckCircle2, color: 'text-success' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border border-border bg-card/40 p-4">
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full bg-muted ${color}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-sm text-muted-foreground">{label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {counts.possiblyTruncated ? (
        <p className="text-xs text-warning">
          המונים מתייחסים לפניות שנטענו בלבד — ייתכן שיש פניות נוספות מעבר לתקרת הטעינה.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="מקור פניות">
        {viewTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={view === tab.id}
            onClick={() => setView(tab.id)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              view === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
            <span className="ms-1.5 tabular-nums opacity-80">
              (
              {tab.id === 'all'
                ? counts.total
                : tab.id === 'public'
                  ? counts.public
                  : counts.registered}
              )
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="סינון לפי סטטוס">
          {bucketTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={bucket === tab.id}
              onClick={() => setBucket(tab.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm transition-colors',
                bucket === tab.id
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1 sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש לפי שם, מייל, נושא…"
              className="w-full rounded-xl border border-border bg-background py-2 pe-3 ps-9 text-sm"
              aria-label="חיפוש פניות"
            />
          </label>
          <select
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
            value={sort}
            onChange={(e) => setSort(e.target.value as SupportSortKey)}
            aria-label="מיון"
          >
            <option value="newest">חדש לישן</option>
            <option value="oldest">ישן לחדש</option>
            <option value="status">לפי סטטוס</option>
            <option value="name">לפי שם</option>
          </select>
        </div>
      </div>

      {loading ? (
        <SupportListSkeleton />
      ) : error ? (
        <EmptyState
          icon={LifeBuoy}
          title="שגיאה בטעינה"
          description={error}
          actionLabel="נסה שוב"
          onAction={() => void load()}
        />
      ) : (
        <div
          className={cn(
            'gap-4',
            isDesktop && selected ? 'grid lg:grid-cols-[minmax(0,1fr)_minmax(22rem,28rem)]' : 'block',
          )}
        >
          <div className="min-w-0 space-y-3">
            {paged.pageItems.length === 0 ? (
              <EmptyState
                icon={LifeBuoy}
                title="אין פניות להצגה"
                description="נסו לשנות את הסינון או את החיפוש."
              />
            ) : (
              <ul className="space-y-2" role="listbox" aria-label="רשימת פניות">
                {paged.pageItems.map((item) => {
                  const active = item.key === selectedKey;
                  const retryHint =
                    item.source === 'public' &&
                    item.inquiry &&
                    shouldShowEmailRetry(
                      item.inquiry.visitor_email_status,
                      item.inquiry.admin_email_status,
                    );
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => void openItem(item)}
                        className={cn(
                          'w-full rounded-xl border p-4 text-start transition-colors',
                          'hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          active
                            ? 'border-primary/50 bg-primary/10'
                            : 'border-border bg-card/30',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-foreground">{item.requesterName}</span>
                              <Badge variant="outline">{item.typeLabel}</Badge>
                              <Badge
                                variant={
                                  item.bucket === 'new'
                                    ? 'destructive'
                                    : item.bucket === 'active'
                                      ? 'warning'
                                      : 'success'
                                }
                              >
                                {item.statusLabel}
                              </Badge>
                              {item.priority ? (
                                <Badge variant={item.priority === 'high' ? 'destructive' : 'outline'}>
                                  {PRIORITY_LABELS[item.priority]}
                                </Badge>
                              ) : null}
                              {retryHint ? (
                                <Badge variant="warning">מייל ממתין לטיפול</Badge>
                              ) : null}
                            </div>
                            <p className="line-clamp-2 text-sm text-foreground/90">{item.subject}</p>
                            <p className="line-clamp-1 text-xs text-muted-foreground">{item.preview}</p>
                            <p
                              className="max-w-full truncate text-xs text-muted-foreground"
                              dir="ltr"
                              title={item.requesterEmail}
                            >
                              {item.requesterEmail}
                            </p>
                          </div>
                          <time
                            className="shrink-0 text-xs tabular-nums text-muted-foreground"
                            dateTime={item.createdAt}
                          >
                            {formatSupportDateTime(item.createdAt)}
                          </time>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {paged.total > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-sm text-muted-foreground">
                <p>
                  מציג {paged.from}–{paged.to} מתוך {paged.total}
                  {counts.possiblyTruncated ? ' (נטענו)' : ''}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={paged.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    הקודם
                  </Button>
                  <span className="tabular-nums">
                    {paged.page} / {paged.totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={paged.page >= paged.totalPages}
                    onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
                  >
                    הבא
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {isDesktop && selected ? (
            <aside className="sticky top-4 hidden max-h-[calc(100vh-6rem)] min-h-0 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-detail-panel p-5 lg:block">
              {detailNode}
              <div className="mt-4 border-t border-border/60 pt-3">
                <Button size="sm" variant="ghost" onClick={closeDetail}>
                  סגור פרטים
                </Button>
              </div>
            </aside>
          ) : null}
        </div>
      )}

      {!isDesktop ? (
        <SlidePanel
          open={Boolean(selected)}
          onClose={closeDetail}
          title={selected?.subject ?? 'פרטי פנייה'}
          className="max-w-full sm:max-w-xl"
        >
          {detailNode}
        </SlidePanel>
      ) : null}
    </div>
  );
}
