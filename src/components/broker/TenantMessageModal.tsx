import { useMemo, useState } from 'react';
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
import {
  isTenantMessagingProductEnabled,
  isTenantOutboundEmailUiEnabled,
} from '../../lib/productCapabilities';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { createTenantMessageBatchInApp } from '../../lib/services/tenantMessagingService';

type TenantMessageModalProps = {
  open: boolean;
  onClose: () => void;
  propertyId?: string;
  recipients: TenantMessageRecipient[];
  onSent?: () => void;
};

export function TenantMessageModal({
  open,
  onClose,
  propertyId,
  recipients,
  onSent,
}: TenantMessageModalProps) {
  const { toast } = useToast();
  const enabled = isTenantMessagingProductEnabled();
  const uniqueRecipients = useMemo(() => dedupeRecipients(recipients), [recipients]);
  const [kind, setKind] = useState<TenantMessageKind>('general');
  const [channel, setChannel] = useState<TenantMessageChannel>('in_app');
  const [subject, setSubject] = useState(TENANT_MESSAGE_TEMPLATES.general.subject);
  const [body, setBody] = useState(TENANT_MESSAGE_TEMPLATES.general.body);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  if (!enabled) {
    return null;
  }

  const previewName = uniqueRecipients[0]?.tenantName ?? 'שוכר';

  const applyKind = (k: TenantMessageKind) => {
    setKind(k);
    const t = TENANT_MESSAGE_TEMPLATES[k];
    setSubject(t.subject);
    setBody(t.body);
  };

  const handleSend = async () => {
    setSending(true);
    try {
      const recipientIds = uniqueRecipients.map((r) => r.tenantId);
      const idempotencyKey = buildIdempotencyKey({ recipientIds, subject, body });
      if (isDemoMode() || channel !== 'in_app') {
        sendTenantMessagesMock({
          idempotencyKey,
          propertyId,
          kind,
          channel,
          subject,
          body,
          recipientIds,
        });
        toast({
          variant: 'success',
          title: isDemoMode()
            ? `[Demo] נרשמה הודעה ל-${recipientIds.length} נמענים`
            : 'נשמר במצב הדגמה מקומי בלבד',
        });
      } else {
        await createTenantMessageBatchInApp({
          idempotencyKey,
          propertyId,
          tenantIds: recipientIds,
          kind,
          subject,
          body,
        });
        toast({
          variant: 'success',
          title: `נרשמה הודעת מערכת ל-${recipientIds.length} שוכרים (ללא דוא״ל)`,
        });
      }
      setConfirmOpen(false);
      onSent?.();
      onClose();
    } catch (e) {
      const msg = e instanceof Error && e.message === 'duplicate_send' ? 'מניעת שליחה כפולה' : 'שליחה נכשלה';
      toast({ variant: 'error', title: msg });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title="משלוח הודעה לשוכרים">
        <div className="max-h-[70vh] space-y-4 overflow-y-auto text-sm">
          <p className="text-muted-foreground">
            נמענים ({uniqueRecipients.length}):{' '}
            {uniqueRecipients.map((r) => r.tenantName).join(' · ')}
          </p>
          <div className="space-y-1.5">
            <label className="font-medium">סוג הודעה</label>
            <select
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
            <label className="font-medium">ערוץ</label>
            <select
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-3"
              value={channel}
              onChange={(e) => setChannel(e.target.value as TenantMessageChannel)}
            >
              <option value="in_app">
                {isDemoMode() ? 'הודעה במערכת (מדומה)' : 'הודעה במערכת (ללא דוא״ל)'}
              </option>
              {isDemoMode() || isTenantOutboundEmailUiEnabled() ? (
                <option value="email_mock">{isDemoMode() ? 'אימייל (מדומה)' : 'אימייל'}</option>
              ) : null}
              <option value="whatsapp_prepare">הכנת WhatsApp (לא שליחה אוטומטית)</option>
            </select>
          </div>
          <input
            className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-3"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="נושא"
          />
          <textarea
            className="min-h-28 w-full rounded-xl border border-border bg-muted/50 px-3 py-2"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
            <p className="mb-1 text-xs font-semibold text-muted-foreground">תצוגה מקדימה</p>
            <p className="font-medium">{subject}</p>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-foreground">
              {renderTemplateBody(body, previewName)}
            </pre>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setConfirmOpen(true)} disabled={!uniqueRecipients.length}>
              המשך לאישור
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              ביטול
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="אישור משלוח">
        <p className="text-sm text-muted-foreground">
          לשלוח הודעה מדומה ל-{uniqueRecipients.length} שוכרים בערוץ «
          {channel === 'in_app' ? 'מערכת' : channel === 'email_mock' ? 'אימייל' : 'WhatsApp'}»?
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