import { AlertCircle, CheckCircle, Clock, LifeBuoy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FilterBar } from '../../components/ui/FilterBar';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import {
  emailStatusLabel,
  inquiryTypeLabel,
  retryOutcomeMessage,
  shouldShowEmailRetry,
} from '../../lib/publicInquiryLabels';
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
import { ServiceError } from '../../lib/services/serviceHelpers';

const STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: 'פתוח',
  in_progress: 'בטיפול',
  resolved: 'נפתר',
};

const STATUS_VARIANTS: Record<SupportTicketStatus, 'destructive' | 'warning' | 'success'> = {
  open: 'destructive',
  in_progress: 'warning',
  resolved: 'success',
};

const PRIORITY_LABELS = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' };

type RowAction = 'status' | 'retry';

type InquiryFlash = {
  tone: 'success' | 'warning' | 'error' | 'info';
  text: string;
};

export function AdminSupportPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [publicInquiries, setPublicInquiries] = useState<PublicSiteInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [ticketSaving, setTicketSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [thread, setThread] = useState<SupportTicketMessage[]>([]);
  const [staffReply, setStaffReply] = useState('');
  /** Per-inquiry busy map — other rows stay interactive. */
  const [busyById, setBusyById] = useState<Record<string, RowAction>>({});
  const busyRef = useRef<Record<string, RowAction>>({});
  const [flashById, setFlashById] = useState<Record<string, InquiryFlash>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError('');
    try {
      const [t, pub] = await Promise.all([
        fetchAdminSupportTickets(debounced),
        fetchAdminPublicSiteInquiries().catch(() => [] as PublicSiteInquiry[]),
      ]);
      setTickets(t);
      setPublicInquiries(pub);
    } catch (err) {
      setError(
        err instanceof ServiceError
          ? err.message
          : 'לא הצלחנו לטעון פניות. ודאו שמיגרציית support_tickets הופעלה.',
      );
      if (!opts?.quiet) setTickets([]);
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      tickets.filter((t) => statusFilter === 'all' || t.status === statusFilter),
    [tickets, statusFilter],
  );

  const stats = useMemo(
    () => ({
      open: tickets.filter((t) => t.status === 'open').length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved').length,
    }),
    [tickets],
  );

  const openTicket = async (ticket: SupportTicket) => {
    setSelected(ticket);
    setAdminNotes(ticket.admin_notes ?? '');
    setSaveMsg('');
    setStaffReply('');
    try {
      setThread(await fetchSupportTicketMessages(ticket.id));
    } catch {
      setThread([]);
    }
  };

  const saveTicket = async (status?: SupportTicketStatus) => {
    if (!selected) return;
    setTicketSaving(true);
    setSaveMsg('');
    try {
      await updateSupportTicketStatus(selected.id, {
        status: status ?? selected.status,
        admin_notes: adminNotes.trim() || null,
      });
      setSaveMsg('נשמר');
      await load({ quiet: true });
      setSelected(null);
    } catch (err) {
      setSaveMsg(err instanceof ServiceError ? err.message : 'שגיאה בשמירה');
    } finally {
      setTicketSaving(false);
    }
  };

  const tryLockRow = (id: string, action: RowAction): boolean => {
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

  const setRowFlash = (id: string, flash: InquiryFlash) => {
    setFlashById((prev) => ({ ...prev, [id]: flash }));
  };

  /** Dashboard scrolls inside <main>, not window — preserve that container. */
  const captureMainScrollTop = () => {
    const main = document.querySelector('main.overflow-y-auto, main[class*="overflow-y-auto"]') as HTMLElement | null;
    return { el: main, top: main?.scrollTop ?? window.scrollY };
  };

  const restoreMainScrollTop = (el: HTMLElement | null, top: number) => {
    requestAnimationFrame(() => {
      if (el) el.scrollTop = top;
      else window.scrollTo({ top });
    });
  };

  const updateInquiryStatus = async (row: PublicSiteInquiry, st: PublicSiteInquiry['status']) => {
    if (!tryLockRow(row.id, 'status')) return;
    const { el, top } = captureMainScrollTop();
    try {
      await updateAdminPublicSiteInquiryStatus(row.id, st);
      setPublicInquiries((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: st } : r)));
      setRowFlash(row.id, { tone: 'success', text: 'סטטוס הפנייה עודכן.' });
    } catch (err) {
      setRowFlash(row.id, {
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בעדכון סטטוס',
      });
    } finally {
      unlockRow(row.id);
      restoreMainScrollTop(el, top);
      if (Object.keys(busyRef.current).length === 0) {
        void load({ quiet: true });
      }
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
      setRowFlash(row.id, { tone: msg.tone, text: msg.text });
      setPublicInquiries((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                visitor_email_status: result.visitorEmailStatus ?? r.visitor_email_status,
                admin_email_status: result.adminEmailStatus ?? r.admin_email_status,
              }
            : r,
        ),
      );
    } catch (err) {
      setRowFlash(row.id, {
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'לא הצלחנו לשלוח את המייל. ניתן לנסות שוב.',
      });
    } finally {
      unlockRow(row.id);
      restoreMainScrollTop(el, top);
      // Avoid quiet reload while other rows are still in-flight (prevents state clobber).
      if (Object.keys(busyRef.current).length === 0) {
        void load({ quiet: true }).then(() => restoreMainScrollTop(el, top));
      }
    }
  };

  const flashToneClass = (tone: 'success' | 'warning' | 'error' | 'info') => {
    if (tone === 'success') return 'text-success';
    if (tone === 'warning') return 'text-warning';
    if (tone === 'error') return 'text-destructive';
    return 'text-muted-foreground';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="פניות ותמיכה"
        description={`${tickets.length} כרטיסי תמיכה · ${publicInquiries.length} פניות מהאתר`}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'פתוחות', value: stats.open, icon: AlertCircle, color: 'text-destructive' },
          { label: 'בטיפול', value: stats.in_progress, icon: Clock, color: 'text-warning' },
          { label: 'נפתרו', value: stats.resolved, icon: CheckCircle, color: 'text-success' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border border-border p-4">
            <div className="flex items-center gap-2">
              <Icon className={`h-5 w-5 ${color}`} />
              <span className="text-2xl font-bold">{value}</span>
            </div>
            <p className="text-sm text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              statusFilter === s ? 'bg-primary text-white' : 'bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            {s === 'all' ? 'הכל' : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש פנייה..." />

      {loading ? (
        <PageLoader />
      ) : error ? (
        <EmptyState
          icon={LifeBuoy}
          title="שגיאה בטעינה"
          description={error}
          actionLabel="נסה שוב"
          onAction={() => load()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="אין פניות"
          description="פניות ממשתמשים יופיעו כאן"
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>נושא</TableHead>
              <TableHead>משתמש</TableHead>
              <TableHead>עדיפות</TableHead>
              <TableHead>סטטוס</TableHead>
              <TableHead>תאריך</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((ticket) => (
              <TableRow key={ticket.id}>
                <TableCell>
                  <p className="font-medium">{ticket.subject}</p>
                  <p className="max-w-xs truncate text-xs text-muted-foreground">{ticket.message}</p>
                </TableCell>
                <TableCell>
                  <p>{ticket.user_name ?? '—'}</p>
                  <p className="text-xs text-muted-foreground">{ticket.user_email}</p>
                </TableCell>
                <TableCell>
                  <Badge variant={ticket.priority === 'high' ? 'destructive' : 'outline'}>
                    {PRIORITY_LABELS[ticket.priority]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANTS[ticket.status]}>{STATUS_LABELS[ticket.status]}</Badge>
                </TableCell>
                <TableCell>{new Date(ticket.created_at).toLocaleString('he-IL')}</TableCell>
                <TableCell>
                  <Button size="sm" variant="outline" onClick={() => openTicket(ticket)}>
                    פתח
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Link to="/admin/users">
        <Button variant="outline">ניהול משתמשים</Button>
      </Link>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.subject ?? 'פנייה'}>
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-border/60 p-2">
              <p className="whitespace-pre-wrap text-muted-foreground">{selected.message}</p>
              {thread.map((m) => (
                <p key={m.id} className={m.is_staff ? 'rounded bg-primary/10 p-2' : 'rounded bg-muted/50 p-2'}>
                  <span className="text-[10px] font-semibold">{m.is_staff ? 'צוות' : 'לקוח'}</span>
                  <br />
                  {m.body}
                </p>
              ))}
            </div>
            <label className="block">
              <span className="text-muted-foreground">תשובה ללקוח (בשרשור)</span>
              <textarea
                className="mt-1 w-full min-h-20 rounded-lg border border-border bg-background p-2"
                value={staffReply}
                onChange={(e) => setStaffReply(e.target.value)}
                placeholder="טקסט שיוצג להיסטוריית הפנייה..."
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={ticketSaving || !staffReply.trim()}
              onClick={async () => {
                if (!selected) return;
                setTicketSaving(true);
                try {
                  await appendSupportTicketMessage(selected.id, staffReply, true);
                  setStaffReply('');
                  setThread(await fetchSupportTicketMessages(selected.id));
                  setSaveMsg('התשובה נשמרה בשרשור');
                } catch (err) {
                  setSaveMsg(err instanceof ServiceError ? err.message : 'שגיאה');
                } finally {
                  setTicketSaving(false);
                }
              }}
            >
              שלח תשובה בשרשור
            </Button>
            <p>
              <span className="text-muted-foreground">מאת: </span>
              {selected.user_name} ({selected.user_email})
            </p>
            <label className="block">
              <span className="text-muted-foreground">הערות אדמין</span>
              <textarea
                className="mt-1 w-full min-h-24 rounded-lg border border-border bg-background p-2"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={ticketSaving} onClick={() => saveTicket('in_progress')}>
                סמן בטיפול
              </Button>
              <Button size="sm" variant="outline" disabled={ticketSaving} onClick={() => saveTicket('resolved')}>
                סמן נפתר
              </Button>
              {selected.status === 'resolved' ? (
                <Button size="sm" variant="outline" disabled={ticketSaving} onClick={() => saveTicket('open')}>
                  פתח מחדש
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" disabled={ticketSaving} onClick={() => saveTicket()}>
                שמור הערות
              </Button>
            </div>
            {saveMsg && <p className="text-primary">{saveMsg}</p>}
          </div>
        )}
      </Modal>

      <section className="space-y-4 border-t border-border pt-8">
        <PageHeader
          title="פניות מהאתר הציבורי"
          description={`${publicInquiries.length} פניות מהטופס הציבורי`}
        />
        <p
          className="text-xs text-muted-foreground"
          title="סטטוס המייל מציג האם ההודעה הועברה לשירות השליחה. הוא אינו מאשר שההודעה הופיעה בתיבת הדואר של הנמען."
        >
          סטטוס המייל מציג האם ההודעה הועברה לשליחה. מעבר עם העכבר להסבר נוסף.
        </p>
        {publicInquiries.length === 0 ? (
          <p className="text-sm text-muted-foreground">אין פניות ציבוריות כרגע.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>סוג</TableHead>
                <TableHead>שם</TableHead>
                <TableHead>דוא״ל</TableHead>
                <TableHead>נושא</TableHead>
                <TableHead>סטטוס</TableHead>
                <TableHead>סטטוס מייל</TableHead>
                <TableHead className="hidden md:table-cell">מקור</TableHead>
                <TableHead className="hidden lg:table-cell">תאריך</TableHead>
                <TableHead>פעולות</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {publicInquiries.map((row) => {
                const rowAction = busyById[row.id];
                const rowBusy = Boolean(rowAction);
                const retryBusy = rowAction === 'retry';
                const statusBusy = rowAction === 'status';
                const flash = flashById[row.id] ?? null;
                return (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-normal">{inquiryTypeLabel(row.inquiry_type)}</TableCell>
                    <TableCell className="max-w-[7rem] whitespace-normal break-words">{row.full_name}</TableCell>
                    <TableCell className="max-w-[9rem] whitespace-normal break-all text-xs">{row.email}</TableCell>
                    <TableCell className="max-w-[8rem] whitespace-normal break-words">{row.subject}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === 'new' ? 'warning' : row.status === 'closed' ? 'success' : 'outline'}>
                        {row.status === 'new' ? 'חדש' : row.status === 'reviewed' ? 'נבדק' : 'סגור'}
                      </Badge>
                    </TableCell>
                    <TableCell className="min-w-[9rem] max-w-[12rem] whitespace-normal text-xs text-muted-foreground">
                      <div>פונה: {emailStatusLabel(row.visitor_email_status)}</div>
                      <div>מנהל: {emailStatusLabel(row.admin_email_status)}</div>
                      {flash && (
                        <p className={`mt-1 whitespace-normal text-[11px] font-medium leading-snug ${flashToneClass(flash.tone)}`}>
                          {flash.text}
                        </p>
                      )}
                    </TableCell>
                    <TableCell
                      className="hidden max-w-[8rem] truncate text-xs md:table-cell"
                      title={row.source_path}
                    >
                      {row.source_path}
                    </TableCell>
                    <TableCell className="hidden text-xs whitespace-nowrap lg:table-cell">
                      {new Date(row.created_at).toLocaleString('he-IL')}
                    </TableCell>
                    <TableCell className="min-w-[11rem]">
                      <div className="flex flex-wrap gap-1">
                        {(['reviewed', 'closed', 'new'] as const).map((st) => (
                          <Button
                            key={st}
                            size="sm"
                            variant="ghost"
                            disabled={rowBusy || row.status === st}
                            onClick={() => updateInquiryStatus(row, st)}
                          >
                            {statusBusy && row.status !== st ? '...' : st === 'new' ? 'חדש' : st === 'reviewed' ? 'נבדק' : 'סגור'}
                          </Button>
                        ))}
                        {shouldShowEmailRetry(row.visitor_email_status, row.admin_email_status) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0"
                            disabled={rowBusy}
                            onClick={() => retryInquiryEmail(row)}
                          >
                            {retryBusy ? 'שולח...' : 'שליחה חוזרת'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
