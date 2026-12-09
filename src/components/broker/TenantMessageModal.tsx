import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import {
  TENANT_MESSAGE_TEMPLATES,
  buildIdempotencyKey,
  dedupeRecipients,
  renderTemplateBody,
  sendTenantMessagesMock,
  type TenantMessageChannel,
  type TenantMessageKind,
  type TenantMessageRecipient,
} from '../../lib/tenantMessaging';
import { useToast } from '../../contexts/ToastContext';
import { isTenantMessagingDbEnabled, isTenantMessagingProductEnabled } from '../../lib/productCapabilities';
import {
  createTenantMessageBatch,
  dispatchTenantMessageBatch,
  type DispatchResult,
} from '../../lib/services/tenantMessagingService';

type TenantMessageModalProps = {
  open: boolean;
  onClose: () => void;
  propertyId?: string;
  recipients: TenantMessageRecipient[];
  onSent?: () => void;
};

type DbChannel = 'in_app' | 'email' | 'whatsapp_prepare';

const DB_CHANNEL_LABELS: Record<DbChannel, string> = {
  in_app: 'תיעוד בכרטיס השוכר (ללא שליחה חיצונית)',
  email: 'אימייל',
  whatsapp_prepare: 'הכנת WhatsApp (פתיחה ידנית, לא נשלח אוטומטית)',
};

function whatsAppTextHref(phone: string | undefined, text: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9) return null;
  const normalized = digits.startsWith('972') ? digits : `972${digits.replace(/^0/, '')}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function TenantMessageModal({ open, onClose, propertyId, recipients, onSent }: TenantMessageModalProps) {
  const { toast } = useToast();
  const enabled = isTenantMessagingProductEnabled();
  const dbMode = isTenantMessagingDbEnabled();
  const uniqueRecipients = useMemo(() => dedupeRecipients(recipients), [recipients]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<TenantMessageKind>('general');
  const [channel, setChannel] = useState<TenantMessageChannel | DbChannel>('in_app');
  const [subject, setSubject] = useState(TENANT_MESSAGE_TEMPLATES.general.subject);
  const [body, setBody] = useState(TENANT_MESSAGE_TEMPLATES.general.body);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [result, setResult] = useState<(DispatchResult & { batchId: string }) | null>(null);

  const recipientKey = uniqueRecipients.map((r) => r.tenantId).join(',');

  useEffect(() => {
    if (!open) return;
    setSelected(new Set(recipientKey ? recipientKey.split(',') : []));
    setIdempotencyKey(crypto.randomUUID());
    setResult(null);
  }, [open, recipientKey]);

  if (!enabled) {
    return null;
  }

  const chosen = uniqueRecipients.filter((r) => selected.has(r.tenantId));
  const previewName = chosen[0]?.tenantName ?? 'שוכר';
  const withoutEmail = chosen.filter((r) => !r.email?.trim()).length;
  const whatsAppTarget = channel === 'whatsapp_prepare' && chosen.length === 1 ? chosen[0] : null;
  const whatsAppLink = whatsAppTarget
    ? whatsAppTextHref(whatsAppTarget.phone, renderTemplateBody(body, whatsAppTarget.tenantName))
    : null;

  const applyKind = (k: TenantMessageKind) => {
    setKind(k);
    const t = TENANT_MESSAGE_TEMPLATES[k];
    setSubject(t.subject);
    setBody(t.body);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const finish = () => {
    setConfirmOpen(false);
    onSent?.();
    onClose();
  };

  const handleDemoSend = () => {
    const recipientIds = chosen.map((r) => r.tenantId);
    sendTenantMessagesMock({
      idempotencyKey: buildIdempotencyKey({ recipientIds, subject, body }),
      propertyId,
      kind,
      channel: channel as TenantMessageChannel,
      subject,
      body,
      recipientIds,
    });
    toast({ variant: 'success', title: `[Demo] נרשמה הודעה ל-${recipientIds.length} נמענים (לא נשלחה בפועל)` });
    finish();
  };

  const handleDbSend = async () => {
    const dbChannel = channel === 'email' ? 'email' : 'in_app';
    const batchId = await createTenantMessageBatch({
      idempotencyKey,
      propertyId,
      tenantIds: chosen.map((r) => r.tenantId),
      channel: dbChannel,
      templateKey: kind,
      subject,
      body,
    });
    if (dbChannel === 'in_app') {
      toast({ variant: 'success', title: `ההודעה תועדה בכרטיס של ${chosen.length} שוכרים` });
      finish();
      return;
    }
    const res = await dispatchTenantMessageBatch(batchId);
    setConfirmOpen(false);
    if (res.failed_count === 0 && res.skipped_count === 0) {
      toast({ variant: 'success', title: `האימייל נשלח ל-${res.sent_count} שוכרים` });
      finish();
      return;
    }
    setResult({ ...res, batchId });
    onSent?.();
  };

  const handleSend = async () => {
    setSending(true);
    try {
      if (dbMode) await handleDbSend();
      else handleDemoSend();
    } catch (e) {
      const msg =
        e instanceof Error && e.message === 'duplicate_send'
          ? 'מניעת שליחה כפולה'
          : e instanceof Error
            ? e.message
            : 'שליחה נכשלה';
      toast({ variant: 'error', title: msg });
    } finally {
      setSending(false);
    }
  };

  const handleRetry = async () => {
    if (!result) return;
    setSending(true);
    try {
      const res = await dispatchTenantMessageBatch(result.batchId, true);
      setResult({ ...res, batchId: result.batchId });
      if (res.failed_count === 0) toast({ variant: 'success', title: 'השליחה החוזרת הצליחה' });
    } catch (e) {
      toast({ variant: 'error', title: e instanceof Error ? e.message : 'שליחה חוזרת נכשלה' });
    } finally {
      setSending(false);
    }
  };

  const channelOptions: [string, string][] = dbMode
    ? (Object.entries(DB_CHANNEL_LABELS) as [string, string][])
    : [
        ['in_app', 'הודעה במערכת (מדומה)'],
        ['email_mock', 'אימייל (מדומה)'],
        ['whatsapp_prepare', 'הכנת WhatsApp (לא שליחה אוטומטית)'],
      ];
  const channelLabel = channelOptions.find(([v]) => v === channel)?.[1] ?? channel;

  return (
    <>
      <Modal open={open} onClose={onClose} title="משלוח הודעה לשוכרים">
        {result ? (
          <div className="space-y-4 text-sm" data-testid="tenant-message-result">
            <p className="font-medium">תוצאות שליחה</p>
            <ul className="space-y-1">
              <li>נשלחו: {result.sent_count}</li>
              <li className={result.failed_count ? 'text-destructive' : undefined}>נכשלו: {result.failed_count}</li>
              <li className="text-muted-foreground">דולגו (ללא אימייל): {result.skipped_count}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              {result.failed_count > 0 ? (
                <Button type="button" onClick={() => void handleRetry()} disabled={sending}>
                  {sending ? 'שולח…' : 'שליחה חוזרת לנכשלים'}
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={onClose}>
                סגירה
              </Button>
            </div>
          </div>
        ) : (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto text-sm">
            {uniqueRecipients.length > 1 ? (
              <fieldset className="space-y-2 rounded-xl border border-border/80 p-3">
                <legend className="px-1 font-medium">
                  נמענים ({chosen.length}/{uniqueRecipients.length})
                </legend>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={chosen.length === uniqueRecipients.length}
                    onChange={(e) =>
                      setSelected(e.target.checked ? new Set(uniqueRecipients.map((r) => r.tenantId)) : new Set())
                    }
                  />
                  כל השוכרים
                </label>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {uniqueRecipients.map((r) => (
                    <label key={r.tenantId} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.has(r.tenantId)}
                        onChange={() => toggle(r.tenantId)}
                        aria-label={`נמען ${r.tenantName}`}
                      />
                      <span>{r.tenantName}</span>
                      {!r.email ? <span className="text-xs text-muted-foreground">(ללא אימייל)</span> : null}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="text-muted-foreground">נמען: {uniqueRecipients[0]?.tenantName ?? '—'}</p>
            )}
            <div className="space-y-1.5">
              <label className="font-medium" htmlFor="tenant-message-kind">
                סוג הודעה
              </label>
              <select
                id="tenant-message-kind"
                className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-3"
                value={kind}
                onChange={(e) => applyKind(e.target.value as TenantMessageKind)}
              >
                {Object.entries(TENANT_MESSAGE_TEMPLATES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-medium" htmlFor="tenant-message-channel">
                ערוץ
              </label>
              <select
                id="tenant-message-channel"
                className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-3"
                value={channel}
                onChange={(e) => setChannel(e.target.value as DbChannel)}
              >
                {channelOptions.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
              {dbMode && channel === 'email' && withoutEmail > 0 ? (
                <p className="text-xs text-warning">{withoutEmail} נמענים ללא אימייל — ידולגו.</p>
              ) : null}
            </div>
            <input
              name="tenant-message-subject"
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-3"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="נושא"
              maxLength={200}
            />
            <textarea
              name="tenant-message-body"
              className="min-h-28 w-full rounded-xl border border-border bg-muted/50 px-3 py-2"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={5000}
            />
            <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">תצוגה מקדימה</p>
              <p className="font-medium">{subject}</p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-foreground">
                {renderTemplateBody(body, previewName)}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2">
              {dbMode && channel === 'whatsapp_prepare' ? (
                whatsAppLink ? (
                  <a
                    href={whatsAppLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
                  >
                    פתיחה ב-WhatsApp
                  </a>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    הכנת WhatsApp זמינה לנמען יחיד עם מספר טלפון תקין.
                  </p>
                )
              ) : (
                <Button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={!chosen.length || !subject.trim() || !body.trim()}
                >
                  המשך לאישור
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose}>
                ביטול
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="אישור משלוח">
        <p className="text-sm text-muted-foreground">
          {dbMode ? 'לשלוח' : 'לשלוח הודעה מדומה'} ל-{chosen.length} שוכרים בערוץ «{channelLabel}»?
        </p>
        <div className="mt-4 flex gap-2">
          <Button type="button" onClick={() => void handleSend()} disabled={sending}>
            {sending ? 'שולח…' : 'אשר שליחה'}
          </Button>
          <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
            ביטול
          </Button>
        </div>
      </Modal>
    </>
  );
}
