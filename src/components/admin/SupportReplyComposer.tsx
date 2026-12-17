import { useEffect, useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import {
  applyReplyTemplate,
  createSupportOutboundReply,
  fetchSupportReplyTemplates,
  sendSupportOutboundReply,
  shouldShowSupportReplyRetry,
  supportReplyDeliveryLabel,
  supportReplyOutcomeMessage,
  type SupportOutboundReply,
  type SupportReplyLocale,
  type SupportReplyTemplate,
} from '../../lib/services/supportReplyService';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { formatSupportDateTime, type UnifiedSupportItem } from '../../lib/supportCenter';

type Flash = { tone: 'success' | 'warning' | 'error' | 'info'; text: string };

type Props = {
  item: UnifiedSupportItem;
  replies: SupportOutboundReply[];
  onRepliesChange: (rows: SupportOutboundReply[]) => void;
  onFlash: (flash: Flash) => void;
  /** After optional email send for registered tickets that also wrote a thread message. */
  onAfterThreadEmail?: () => void;
  appendThreadThenEmail?: (body: string) => Promise<string | null>;
};

function flashClass(tone: Flash['tone']) {
  if (tone === 'success') return 'border-success/40 bg-success/10 text-success';
  if (tone === 'warning') return 'border-warning/40 bg-warning/10 text-warning';
  if (tone === 'error') return 'border-destructive/40 bg-destructive/10 text-destructive';
  return 'border-border bg-muted/40 text-muted-foreground';
}

export function SupportReplyComposer({
  item,
  replies,
  onRepliesChange,
  onFlash,
  appendThreadThenEmail,
}: Props) {
  const [templates, setTemplates] = useState<SupportReplyTemplate[]>([]);
  const [locale, setLocale] = useState<SupportReplyLocale>('he');
  const [templateId, setTemplateId] = useState<string>('');
  const [subject, setSubject] = useState(`Re: ${item.subject}`);
  const [body, setBody] = useState('');
  const [alsoEmail, setAlsoEmail] = useState(false);
  const [preview, setPreview] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryBusyId, setRetryBusyId] = useState<string | null>(null);

  const isPublic = item.source === 'public';
  const emailRequired = isPublic || alsoEmail;

  useEffect(() => {
    void fetchSupportReplyTemplates()
      .then((rows) => {
        setTemplates(rows);
        const first = rows.find((t) => t.locale === 'he') ?? rows[0];
        if (first) setTemplateId(first.id);
      })
      .catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    setSubject(`Re: ${item.subject}`);
    setBody('');
    setAlsoEmail(false);
    setPreview(false);
    setConfirmOpen(false);
  }, [item.key, item.subject]);

  const localeTemplates = useMemo(
    () => templates.filter((t) => t.locale === locale),
    [templates, locale],
  );

  const selectedTemplate = localeTemplates.find((t) => t.id === templateId) ?? localeTemplates[0];

  const applySelectedTemplate = () => {
    if (!selectedTemplate) return;
    const rendered = applyReplyTemplate(selectedTemplate, {
      name: item.requesterName,
      subject: item.subject,
      body: body.trim() || (locale === 'he' ? '…' : '…'),
    });
    setSubject(rendered.subject);
    // Keep staff-authored body; template wraps with greeting/signature via subject mainly.
    // For empty body, seed with template body placeholders resolved without custom body.
    if (!body.trim()) {
      const seeded = applyReplyTemplate(selectedTemplate, {
        name: item.requesterName,
        subject: item.subject,
        body: locale === 'he' ? 'כאן ייכתב תוכן התשובה.' : 'Your reply content goes here.',
      });
      setBody(seeded.body);
    }
  };

  useEffect(() => {
    if (selectedTemplate && selectedTemplate.id !== templateId) {
      setTemplateId(selectedTemplate.id);
    }
  }, [locale, selectedTemplate, templateId]);

  const recipient = item.requesterEmail;
  const channelLabel = isPublic
    ? 'מייל לפונה ציבורי'
    : alsoEmail
      ? 'שרשור פנימי + מייל למשתמש'
      : 'שרשור פנימי בלבד';

  const doSendEmail = async (threadMessageId?: string | null) => {
    const created = await createSupportOutboundReply({
      source: item.source,
      inquiryId: item.source === 'public' ? item.id : undefined,
      ticketId: item.source === 'registered' ? item.id : undefined,
      subject: subject.trim(),
      bodyText: body.trim(),
      locale,
      templateId: selectedTemplate?.id ?? null,
      threadMessageId: threadMessageId ?? null,
    });
    onRepliesChange([...replies, created]);
    const result = await sendSupportOutboundReply(created.id, { retry: false });
    const msg = supportReplyOutcomeMessage(result.outcome);
    onFlash({ tone: msg.tone, text: msg.text });
    if (result.deliveryStatus) {
      onRepliesChange(
        [...replies, created].map((r) =>
          r.id === created.id
            ? {
                ...r,
                delivery_status: (result.deliveryStatus as SupportOutboundReply['delivery_status']) ?? r.delivery_status,
                provider_message_id: result.providerMessageId ?? r.provider_message_id,
                delivery_uncertain: Boolean(result.deliveryUncertain),
                updated_at: new Date().toISOString(),
              }
            : r,
        ),
      );
    }
  };

  const submit = async () => {
    if (busy) return;
    if (!body.trim()) {
      onFlash({ tone: 'error', text: 'נא לכתוב תוכן תשובה.' });
      return;
    }
    if (emailRequired && !subject.trim()) {
      onFlash({ tone: 'error', text: 'נא למלא נושא למייל.' });
      return;
    }
    if (emailRequired && (!recipient || recipient === '—')) {
      onFlash({ tone: 'error', text: 'אין כתובת מייל לנמען.' });
      return;
    }

    setBusy(true);
    try {
      if (item.source === 'registered' && !alsoEmail) {
        // Thread-only path is handled by existing staff reply controls.
        onFlash({
          tone: 'info',
          text: 'לשליחה בשרשור בלבד השתמשו באזור השרשור למעלה. סמנו «שלח גם במייל» כדי לשלוח מייל.',
        });
        return;
      }

      if (item.source === 'registered' && alsoEmail) {
        if (!confirmOpen) {
          setConfirmOpen(true);
          return;
        }
        let threadId: string | null = null;
        if (appendThreadThenEmail) {
          try {
            threadId = await appendThreadThenEmail(body.trim());
          } catch (threadErr) {
            onFlash({
              tone: 'error',
              text:
                threadErr instanceof ServiceError
                  ? `השרשור לא נשמר — המייל לא נשלח. ${threadErr.message}`
                  : 'השרשור לא נשמר — המייל לא נשלח.',
            });
            return;
          }
          if (!threadId) {
            onFlash({
              tone: 'error',
              text: 'השרשור לא נשמר — המייל לא נשלח.',
            });
            return;
          }
        }
        const created = await createSupportOutboundReply({
          source: item.source,
          ticketId: item.id,
          subject: subject.trim(),
          bodyText: body.trim(),
          locale,
          templateId: selectedTemplate?.id ?? null,
          threadMessageId: threadId,
        });
        onRepliesChange([...replies, created]);
        const result = await sendSupportOutboundReply(created.id, { retry: false });
        const msg = supportReplyOutcomeMessage(result.outcome);
        if (result.outcome === 'sent_to_provider') {
          onFlash({ tone: 'success', text: 'השרשור נשמר והמייל הועבר לשליחה.' });
          setBody('');
        } else if (result.outcome === 'delivery_uncertain') {
          onFlash({
            tone: 'warning',
            text: 'השרשור נשמר, אך לא ניתן לאמת את שליחת המייל. שליחה חוזרת חסומה עד בדיקה.',
          });
        } else {
          onFlash({
            tone: 'warning',
            text: `השרשור נשמר, אך שליחת המייל נכשלה. ${msg.text}`,
          });
        }
        if (result.deliveryStatus) {
          onRepliesChange(
            [...replies, created].map((r) =>
              r.id === created.id
                ? {
                    ...r,
                    delivery_status:
                      (result.deliveryStatus as SupportOutboundReply['delivery_status']) ??
                      r.delivery_status,
                    provider_message_id: result.providerMessageId ?? r.provider_message_id,
                    delivery_uncertain: Boolean(result.deliveryUncertain),
                    thread_message_id: threadId,
                    updated_at: new Date().toISOString(),
                  }
                : r,
            ),
          );
        }
        setConfirmOpen(false);
        return;
      }

      // Public: email is the primary channel.
      if (!confirmOpen) {
        setConfirmOpen(true);
        return;
      }
      await doSendEmail(null);
      setConfirmOpen(false);
      setBody('');
    } catch (err) {
      onFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בשליחת התשובה.',
      });
    } finally {
      setBusy(false);
    }
  };

  const retryReply = async (row: SupportOutboundReply) => {
    if (retryBusyId || !shouldShowSupportReplyRetry(row.delivery_status, row.delivery_uncertain)) return;
    const confirmed = window.confirm(
      'לבצע שליחה חוזרת של תשובת הצוות?\nיישלח מחדש רק אם הניסיון הקודם נכשל או לא הושלם.',
    );
    if (!confirmed) return;
    setRetryBusyId(row.id);
    try {
      const result = await sendSupportOutboundReply(row.id, { retry: true });
      const msg = supportReplyOutcomeMessage(result.outcome);
      onFlash({ tone: msg.tone, text: msg.text });
      onRepliesChange(
        replies.map((r) =>
          r.id === row.id
            ? {
                ...r,
                delivery_status:
                  (result.deliveryStatus as SupportOutboundReply['delivery_status']) ?? r.delivery_status,
                provider_message_id: result.providerMessageId ?? r.provider_message_id,
                delivery_uncertain: Boolean(result.deliveryUncertain),
                updated_at: new Date().toISOString(),
              }
            : r,
        ),
      );
    } catch (err) {
      onFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'שגיאה בשליחה חוזרת.',
      });
    } finally {
      setRetryBusyId(null);
    }
  };

  return (
    <section className="space-y-4 border-t border-border/60 pt-4" aria-label="מענה אישי">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">מענה אישי</h3>
        <Badge variant="outline">{channelLabel}</Badge>
      </div>

      {replies.length > 0 ? (
        <div className="max-h-48 space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-border/70 p-3">
          {replies.map((r) => (
            <div key={r.id} className="rounded-lg bg-primary/10 p-3 text-sm">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>צוות → מייל · {supportReplyDeliveryLabel(r.delivery_status)}</span>
                <span>{formatSupportDateTime(r.created_at)}</span>
              </div>
              <p className="font-medium">{r.subject}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{r.body_text}</p>
              {shouldShowSupportReplyRetry(r.delivery_status, r.delivery_uncertain) ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={Boolean(retryBusyId)}
                  onClick={() => void retryReply(r)}
                >
                  {retryBusyId === r.id ? 'שולח…' : 'שליחה חוזרת'}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">אין עדיין תשובות מייל שנשמרו לפנייה זו.</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">שפת המייל</span>
          <select
            className="w-full rounded-xl border border-border bg-background px-3 py-2"
            value={locale}
            onChange={(e) => setLocale(e.target.value as SupportReplyLocale)}
            disabled={busy}
          >
            <option value="he">עברית</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">תבנית</span>
          <div className="flex gap-2">
            <select
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
              value={selectedTemplate?.id ?? ''}
              onChange={(e) => setTemplateId(e.target.value)}
              disabled={busy || localeTemplates.length === 0}
            >
              {localeTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={applySelectedTemplate}>
              החל
            </Button>
          </div>
        </label>
      </div>

      {item.source === 'registered' ? (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={alsoEmail}
            onChange={(e) => {
              setAlsoEmail(e.target.checked);
              setConfirmOpen(false);
            }}
            disabled={busy}
          />
          <span>
            שלח גם במייל
            <span className="mt-0.5 block text-xs text-muted-foreground">
              כבוי כברירת מחדל. השרשור הפנימי נשאר הערוץ העיקרי.
            </span>
          </span>
        </label>
      ) : null}

      {emailRequired ? (
        <>
          <label className="block space-y-1 text-sm">
            <span className="text-xs text-muted-foreground">נושא המייל</span>
            <input
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={busy}
              dir={locale === 'he' ? 'rtl' : 'ltr'}
            />
          </label>
          <div className="rounded-xl border border-border/60 bg-muted/15 p-3 text-xs text-muted-foreground">
            <p>
              נמען: <span dir="ltr">{recipient}</span>
            </p>
            <p className="mt-1">ערוץ: מייל (Resend) · סטטוס מציג העברה לשליחה בלבד, לא מסירה לתיבה.</p>
            <p className="mt-1">אין קליטה אוטומטית של תשובות נכנסות במייל בשלב זה.</p>
          </div>
        </>
      ) : null}

      <label className="block space-y-1 text-sm">
        <span className="text-xs text-muted-foreground">תוכן התשובה</span>
        <textarea
          className="w-full min-h-28 rounded-xl border border-border bg-background p-3 text-sm"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          disabled={busy}
          dir={locale === 'he' ? 'rtl' : 'ltr'}
          placeholder={locale === 'he' ? 'כתבו את תשובת הצוות…' : 'Write the staff reply…'}
        />
      </label>

      {preview ? (
        <div
          className="rounded-xl border border-border bg-card/40 p-4 text-sm"
          dir={locale === 'he' ? 'rtl' : 'ltr'}
        >
          <p className="text-xs text-muted-foreground">תצוגה מקדימה</p>
          {emailRequired ? <p className="mt-1 font-semibold">{subject}</p> : null}
          <p className="mt-2 whitespace-pre-wrap break-words">{body}</p>
        </div>
      ) : null}

      {confirmOpen && emailRequired ? (
        <div className={`rounded-xl border px-3 py-2 text-sm ${flashClass('warning')}`}>
          לאשר שליחת מייל אל {recipient}? הפעולה תירשם ב־Audit ולא תשנה אוטומטית את סטטוס הפנייה.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPreview((p) => !p)}>
          {preview ? 'הסתר תצוגה מקדימה' : 'תצוגה מקדימה'}
        </Button>
        {emailRequired ? (
          <Button type="button" size="sm" disabled={busy || !body.trim()} onClick={() => void submit()}>
            {busy ? 'שולח…' : confirmOpen ? 'אישור שליחה' : 'שלח מייל'}
          </Button>
        ) : null}
        {confirmOpen ? (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmOpen(false)}>
            ביטול
          </Button>
        ) : null}
      </div>
    </section>
  );
}
