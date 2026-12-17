import { Check, ChevronDown, Copy, Mail, Phone } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { emailStatusLabel, shouldShowEmailRetry } from '../../lib/publicInquiryLabels';
import {
  copyText,
  formatSupportDateTime,
  type UnifiedSupportItem,
} from '../../lib/supportCenter';
import type { PublicSiteInquiry } from '../../lib/services/publicSiteInquiryService';
import type {
  SupportTicketMessage,
  SupportTicketStatus,
} from '../../lib/services/supportTicketsService';

const PRIORITY_LABELS = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' } as const;

type Flash = { tone: 'success' | 'warning' | 'error' | 'info'; text: string };

type Props = {
  item: UnifiedSupportItem;
  thread: SupportTicketMessage[];
  adminNotes: string;
  onAdminNotesChange: (value: string) => void;
  staffReply: string;
  onStaffReplyChange: (value: string) => void;
  flash: Flash | null;
  ticketBusy: boolean;
  inquiryBusy: 'status' | 'retry' | null;
  onSaveTicket: (status?: SupportTicketStatus) => void;
  onSendThreadReply: () => void;
  onUpdateInquiryStatus: (status: PublicSiteInquiry['status']) => void;
  onRetryInquiry: () => void;
};

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  if (!value || value === '—') {
    return (
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm">—</p>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5 flex min-w-0 items-start gap-2">
        <p className="min-w-0 flex-1 break-all text-sm font-medium" dir="ltr">
          {value}
        </p>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0"
          aria-label={`העתק ${label}`}
          onClick={async () => {
            const ok = await copyText(value);
            if (ok) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }
          }}
        >
          {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

function flashClass(tone: Flash['tone']) {
  if (tone === 'success') return 'border-success/40 bg-success/10 text-success';
  if (tone === 'warning') return 'border-warning/40 bg-warning/10 text-warning';
  if (tone === 'error') return 'border-destructive/40 bg-destructive/10 text-destructive';
  return 'border-border bg-muted/40 text-muted-foreground';
}

export function SupportDetailPanel({
  item,
  thread,
  adminNotes,
  onAdminNotesChange,
  staffReply,
  onStaffReplyChange,
  flash,
  ticketBusy,
  inquiryBusy,
  onSaveTicket,
  onSendThreadReply,
  onUpdateInquiryStatus,
  onRetryInquiry,
}: Props) {
  const [techOpen, setTechOpen] = useState(false);
  const inquiry = item.inquiry;
  const ticket = item.ticket;
  const showRetry =
    item.source === 'public' &&
    inquiry &&
    shouldShowEmailRetry(inquiry.visitor_email_status, inquiry.admin_email_status);

  return (
    <div className="flex h-full min-h-0 flex-col gap-5">
      <header className="space-y-3 border-b border-border/70 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={item.source === 'public' ? 'outline' : 'default'}>{item.typeLabel}</Badge>
          <Badge
            variant={
              item.bucket === 'new' ? 'destructive' : item.bucket === 'active' ? 'warning' : 'success'
            }
          >
            {item.statusLabel}
          </Badge>
          {item.priority ? (
            <Badge variant={item.priority === 'high' ? 'destructive' : 'outline'}>
              עדיפות {PRIORITY_LABELS[item.priority]}
            </Badge>
          ) : null}
        </div>
        <h2 className="text-xl font-semibold leading-snug text-foreground">{item.subject}</h2>
        <p className="text-sm text-muted-foreground">
          התקבל ב־{formatSupportDateTime(item.createdAt)}
          {item.updatedAt ? ` · עודכן ${formatSupportDateTime(item.updatedAt)}` : ''}
        </p>
      </header>

      {flash ? (
        <div
          role="status"
          className={`rounded-xl border px-3 py-2 text-sm font-medium ${flashClass(flash.tone)}`}
        >
          {flash.text}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <CopyField label="שם הפונה" value={item.requesterName} />
        <CopyField label="דוא״ל" value={item.requesterEmail} />
        {item.requesterPhone ? (
          <CopyField label="טלפון" value={item.requesterPhone} />
        ) : (
          <div>
            <p className="text-xs text-muted-foreground">טלפון</p>
            <p className="text-sm text-muted-foreground">לא צוין</p>
          </div>
        )}
        <div>
          <p className="text-xs text-muted-foreground">סוג פנייה</p>
          <p className="text-sm font-medium">{item.typeLabel}</p>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">תוכן ההודעה</h3>
        <div className="max-h-[min(40vh,28rem)] overflow-y-auto overscroll-contain rounded-xl border border-border/70 bg-muted/20 p-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
            {item.source === 'public'
              ? inquiry?.message?.trim() || '—'
              : ticket?.message?.trim() || '—'}
          </p>
        </div>
      </section>

      {item.source === 'registered' && ticket ? (
        <>
          <section className="space-y-3" aria-label="שרשור פנייה">
            <h3 className="text-sm font-semibold">שרשור</h3>
            <div className="max-h-56 space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-border/70 p-3">
              {thread.length === 0 ? (
                <p className="text-sm text-muted-foreground">אין הודעות נוספות בשרשור.</p>
              ) : (
                thread.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg p-3 text-sm ${
                      m.is_staff ? 'bg-primary/10' : 'bg-muted/50'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-muted-foreground">
                      <span>{m.is_staff ? 'צוות' : 'לקוח'}</span>
                      <span>{formatSupportDateTime(m.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  </div>
                ))
              )}
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">תשובה בשרשור (פנימי)</span>
              <textarea
                className="w-full min-h-20 rounded-xl border border-border bg-background p-3 text-sm"
                value={staffReply}
                onChange={(e) => onStaffReplyChange(e.target.value)}
                placeholder="טקסט שיוצג בהיסטוריית הפנייה…"
                disabled={ticketBusy}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={ticketBusy || !staffReply.trim()}
              onClick={onSendThreadReply}
            >
              שלח תשובה בשרשור
            </Button>
          </section>

          <section className="space-y-2">
            <label className="block space-y-1">
              <span className="text-sm font-semibold">הערות פנימיות</span>
              <textarea
                className="w-full min-h-24 rounded-xl border border-border bg-background p-3 text-sm"
                value={adminNotes}
                onChange={(e) => onAdminNotesChange(e.target.value)}
                disabled={ticketBusy}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={ticketBusy} onClick={() => onSaveTicket('in_progress')}>
                סמן בטיפול
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={ticketBusy}
                onClick={() => onSaveTicket('resolved')}
              >
                סמן נפתר
              </Button>
              {ticket.status === 'resolved' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={ticketBusy}
                  onClick={() => onSaveTicket('open')}
                >
                  פתח מחדש
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" disabled={ticketBusy} onClick={() => onSaveTicket()}>
                שמור הערות
              </Button>
            </div>
          </section>
        </>
      ) : null}

      {item.source === 'public' && inquiry ? (
        <section className="space-y-3" aria-label="פעולות פנייה ציבורית">
          <h3 className="text-sm font-semibold">עדכון סטטוס</h3>
          <div className="flex flex-wrap gap-2">
            {(['new', 'reviewed', 'closed'] as const).map((st) => {
              const label = st === 'new' ? 'חדש' : st === 'reviewed' ? 'נבדק' : 'סגור';
              return (
                <Button
                  key={st}
                  size="sm"
                  variant={inquiry.status === st ? 'default' : 'outline'}
                  disabled={Boolean(inquiryBusy) || inquiry.status === st}
                  onClick={() => onUpdateInquiryStatus(st)}
                >
                  {inquiryBusy === 'status' && inquiry.status !== st ? 'שומר…' : label}
                </Button>
              );
            })}
          </div>
          {showRetry ? (
            <Button
              size="sm"
              variant="outline"
              disabled={Boolean(inquiryBusy)}
              onClick={onRetryInquiry}
            >
              {inquiryBusy === 'retry' ? 'שולח…' : 'שליחה חוזרת של מייל'}
            </Button>
          ) : null}
          <div className="rounded-xl border border-border/60 bg-muted/15 p-3 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              מייל לפונה: {emailStatusLabel(inquiry.visitor_email_status)}
            </p>
            <p className="mt-1 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              מייל למנהל: {emailStatusLabel(inquiry.admin_email_status)}
            </p>
            <p className="mt-2 leading-snug">
              סטטוס המייל מציג האם ההודעה הועברה לשליחה. הוא אינו מאשר הגעה לתיבת הדואר.
            </p>
          </div>
        </section>
      ) : null}

      {/* Reserved structure for Sprint C/D — no inactive CTAs. */}
      <div className="mt-auto space-y-2 border-t border-border/60 pt-4" data-support-extensible="c-d" />

      <details
        className="rounded-xl border border-border/70 bg-muted/10"
        open={techOpen}
        onToggle={(e) => setTechOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-muted-foreground">
          <span>פרטים טכניים</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${techOpen ? 'rotate-180' : ''}`} />
        </summary>
        <div className="space-y-2 border-t border-border/60 px-4 py-3 font-mono text-[11px] text-muted-foreground" dir="ltr">
          <p>id: {item.id}</p>
          <p>source: {item.source}</p>
          <p>status_raw: {item.statusRaw}</p>
          {inquiry ? (
            <>
              <p>source_path: {inquiry.source_path}</p>
              <p>visitor_email_status: {inquiry.visitor_email_status ?? 'null'}</p>
              <p>admin_email_status: {inquiry.admin_email_status ?? 'null'}</p>
              <p>inquiry_type: {inquiry.inquiry_type}</p>
            </>
          ) : null}
          {ticket ? (
            <>
              <p>user_id: {ticket.user_id}</p>
              <p>priority: {ticket.priority}</p>
            </>
          ) : null}
        </div>
      </details>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Mail className="h-3.5 w-3.5" />
          {item.requesterEmail}
        </span>
        {item.requesterPhone ? (
          <span className="inline-flex items-center gap-1" dir="ltr">
            <Phone className="h-3.5 w-3.5" />
            {item.requesterPhone}
          </span>
        ) : null}
      </div>
    </div>
  );
}
