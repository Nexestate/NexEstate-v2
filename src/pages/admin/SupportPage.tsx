import { AlertCircle, CheckCircle, Clock, LifeBuoy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [thread, setThread] = useState<SupportTicketMessage[]>([]);
  const [staffReply, setStaffReply] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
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
      setTickets([]);
    } finally {
      setLoading(false);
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
    setSaving(true);
    setSaveMsg('');
    try {
      await updateSupportTicketStatus(selected.id, {
        status: status ?? selected.status,
        admin_notes: adminNotes.trim() || null,
      });
      setSaveMsg('נשמר');
      await load();
      setSelected(null);
    } catch (err) {
      setSaveMsg(err instanceof ServiceError ? err.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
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
          onAction={load}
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
                <TableCell>{new Date(ticket.created_at).toLocaleDateString('he-IL')}</TableCell>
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

      <p className="text-xs text-muted-foreground">
        תמיכה אסינכרונית: תשובה בשרשור נשמרת להיסטוריית הפנייה. אין שליחת מייל אמיתית בשלב זה.
      </p>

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
              disabled={saving || !staffReply.trim()}
              onClick={async () => {
                if (!selected) return;
                setSaving(true);
                try {
                  await appendSupportTicketMessage(selected.id, staffReply, true);
                  setStaffReply('');
                  setThread(await fetchSupportTicketMessages(selected.id));
                  setSaveMsg('התשובה נשמרה בשרשור');
                } catch (err) {
                  setSaveMsg(err instanceof ServiceError ? err.message : 'שגיאה');
                } finally {
                  setSaving(false);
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
              <Button size="sm" disabled={saving} onClick={() => saveTicket('in_progress')}>
                סמן בטיפול
              </Button>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => saveTicket('resolved')}>
                סמן נפתר
              </Button>
              {selected.status === 'resolved' ? (
                <Button size="sm" variant="outline" disabled={saving} onClick={() => saveTicket('open')}>
                  פתח מחדש
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" disabled={saving} onClick={() => saveTicket()}>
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
          description={`${publicInquiries.length} פניות · סטטוס מייל = קבלת ספק בלבד (לא אימות תיבה)`}
        />
        {publicInquiries.length === 0 ? (
          <p className="text-sm text-muted-foreground">אין פניות ציבוריות או שמיגרציית public_site_inquiries טרם הופעלה.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>סוג</TableHead>
                <TableHead>שם</TableHead>
                <TableHead>דוא״ל</TableHead>
                <TableHead>נושא</TableHead>
                <TableHead>סטטוס</TableHead>
                <TableHead>מייל (ספק)</TableHead>
                <TableHead>מקור</TableHead>
                <TableHead>תאריך</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {publicInquiries.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.inquiry_type}</TableCell>
                  <TableCell>{row.full_name}</TableCell>
                  <TableCell>{row.email}</TableCell>
                  <TableCell>{row.subject}</TableCell>
                  <TableCell>
                    <Badge variant={row.status === 'new' ? 'warning' : row.status === 'closed' ? 'success' : 'outline'}>
                      {row.status === 'new' ? 'חדש' : row.status === 'reviewed' ? 'נבדק' : 'סגור'}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[7rem] truncate text-xs text-muted-foreground">
                    {row.visitor_email_status ?? '—'} / {row.admin_email_status ?? '—'}
                  </TableCell>
                  <TableCell className="max-w-[8rem] truncate text-xs">{row.source_path}</TableCell>
                  <TableCell className="text-xs">{new Date(row.created_at).toLocaleString('he-IL')}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(['reviewed', 'closed', 'new'] as const).map((st) => (
                        <Button
                          key={st}
                          size="sm"
                          variant="ghost"
                          disabled={saving || row.status === st}
                          onClick={async () => {
                            setSaving(true);
                            try {
                              await updateAdminPublicSiteInquiryStatus(row.id, st);
                              await load();
                            } catch (err) {
                              setError(err instanceof ServiceError ? err.message : 'שגיאה בעדכון סטטוס');
                            } finally {
                              setSaving(false);
                            }
                          }}
                        >
                          {st === 'new' ? 'חדש' : st === 'reviewed' ? 'נבדק' : 'סגור'}
                        </Button>
                      ))}
                      {((!row.visitor_email_status ||
                        !row.admin_email_status ||
                        ['failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending', 'sending'].includes(
                          row.visitor_email_status ?? '',
                        ) ||
                        ['failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending', 'sending'].includes(
                          row.admin_email_status ?? '',
                        )) &&
                        !(
                          row.visitor_email_status === 'sent_to_provider' &&
                          row.admin_email_status === 'sent_to_provider'
                        )) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={async () => {
                            setSaving(true);
                            try {
                              await retryPublicInquiryEmailNotify(row.id);
                              await load();
                            } catch (err) {
                              setError(
                                err instanceof ServiceError ? err.message : 'שגיאה בניסיון שליחה מחדש',
                              );
                            } finally {
                              setSaving(false);
                            }
                          }}
                        >
                          נסה מייל מחדש
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
