import { Check, Copy, FileDown, Mail, MessageCircle } from 'lucide-react';
import { SIGNING_STATUS_LABELS, type SigningLink } from '../../types/domain';
import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { isAdminRole } from '../../lib/edgeFunctionErrors';
import { fetchClients } from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { BrokerageAgreementSteps, brokerageExtraDefaults } from './BrokerageAgreementSteps';
import {
  buildBrokerageHiddenDetailsForCreate,
  fetchBrokerageDraftById,
  finalizeBrokerageAgreementDraft,
  saveBrokerageAgreementDraft,
} from '../../lib/services/brokerageAgreementDraftService';
import { generateAgreementPdf } from '../../lib/services/edgeFunctions';
import {
  validateEmail,
  validateName,
  validatePercent,
  validatePhone,
  validatePositiveNumber,
  validateRequired,
} from '../../lib/validation';

export interface SigningLinkFormValues {
  client_name: string;
  client_phone: string;
  client_email: string;
  deal_type: string;
  agreement_type: string;
  property_description: string;
  exact_address: string;
  show_address_before_signing: boolean;
  price: string;
  hidden_details: string;
  commission_type: string;
  commission_percent: string;
  minimum_commission: string;
  valid_days: string;
  payment_days: string;
}

const DRAFT_STORAGE_KEY = 'nexestate.brokerageAgreementDraft.v1';
/** Last wizard step index (תצוגה מקדימה). */
const STEPS_LAST = 6;

const DEFAULTS: SigningLinkFormValues = {
  client_name: '',
  client_phone: '',
  client_email: '',
  deal_type: 'sale',
  agreement_type: 'exclusive',
  property_description: '',
  exact_address: '',
  show_address_before_signing: false,
  price: '',
  hidden_details: '',
  commission_type: 'percentage',
  commission_percent: '2',
  minimum_commission: '',
  valid_days: '30',
  payment_days: '3',
};

export type SigningLinkCreateResult = {
  token: string;
  linkId: string;
  clientEmail: string;
  clientName: string;
  status: SigningLink['status'];
  sent_at?: string | null;
};

interface CreateSigningLinkModalProps {
  open: boolean;
  onClose: () => void;
  /** Load envelope from signing_links server draft. */
  resumeDraftId?: string | null;
  onSubmit: (values: SigningLinkFormValues) => Promise<SigningLinkCreateResult | void>;
  onSendEmail?: (ctx: SigningLinkCreateResult) => Promise<{ sent: boolean; error?: string; providerDetail?: string }>;
  /** Refresh agreements list after finalize/create. */
  onLinkCreated?: () => void;
}

export function CreateSigningLinkModal({
  open,
  onClose,
  resumeDraftId,
  onSubmit,
  onSendEmail,
  onLinkCreated,
}: CreateSigningLinkModalProps) {
  const { user } = useAuth();
  const [form, setForm] = useState(DEFAULTS);
  const [extra, setExtra] = useState(brokerageExtraDefaults);
  const [wizardStep, setWizardStep] = useState(0);
  const [clients, setClients] = useState<Awaited<ReturnType<typeof fetchClients>>>([]);
  const [clientQuery, setClientQuery] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<SigningLinkCreateResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailAdminDetail, setEmailAdminDetail] = useState<string | null>(null);
  const [serverDraftId, setServerDraftId] = useState<string | null>(null);
  const [serverDraftMsg, setServerDraftMsg] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setForm(DEFAULTS);
      setExtra(brokerageExtraDefaults);
      setWizardStep(0);
      setClientQuery('');
      setErrors({});
      setCreated(null);
      setCopied(false);
      setEmailError(null);
      setEmailAdminDetail(null);
      setServerDraftId(null);
      setServerDraftMsg(null);
      return;
    }
    void (async () => {
      if (resumeDraftId && user?.id) {
        const env = await fetchBrokerageDraftById(user.id, resumeDraftId);
        if (env) {
          setForm({ ...DEFAULTS, ...env.form });
          setExtra({ ...brokerageExtraDefaults, ...env.extra });
          setWizardStep(env.wizardStep);
          setServerDraftId(env.draftId);
          setServerDraftMsg('טיוטה נטענה מהשרת');
          return;
        }
      }
      try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            form?: SigningLinkFormValues;
            extra?: typeof brokerageExtraDefaults;
            step?: number;
          };
          if (parsed.form) setForm({ ...DEFAULTS, ...parsed.form });
          if (parsed.extra) setExtra({ ...brokerageExtraDefaults, ...parsed.extra });
          if (typeof parsed.step === 'number') setWizardStep(parsed.step);
        }
      } catch {
        /* ignore */
      }
    })();
  }, [open, resumeDraftId, user?.id]);

  useEffect(() => {
    if (!open || created) return;
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ form, extra, step: wizardStep, updatedAt: new Date().toISOString() }),
    );
  }, [open, created, form, extra, wizardStep]);

  useEffect(() => {
    if (!open || !user?.id) return;
  void fetchClients(user.id).then(setClients).catch(() => setClients([]));
  }, [open, user?.id]);

  const set = (key: keyof SigningLinkFormValues, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const signingUrl = created ? `${window.location.origin}/sign/${created.token}` : '';

  const copyUrl = () => {
    if (!signingUrl) return;
    void navigator.clipboard.writeText(signingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappShare = () => {
    if (!created) return;
    const phone = form.client_phone.replace(/\D/g, '');
    const text = encodeURIComponent(
      `שלום ${created.clientName}, מצורף קישור לחתימה דיגיטלית על הסכם התיווך: ${signingUrl}`,
    );
    const waPhone = phone.startsWith('0') ? `972${phone.slice(1)}` : phone;
    window.open(`https://wa.me/${waPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const validateStep = (forStep?: number): boolean => {
    const next: Record<string, string> = {};
    const step = forStep ?? wizardStep;
    if (step >= 1) {
      const name = validateName(form.client_name);
      if (!name.isValid) next.client_name = name.error!;
      const phone = validatePhone(form.client_phone);
      if (!phone.isValid) next.client_phone = phone.error!;
      const email = validateEmail(form.client_email, true);
      if (!email.isValid) next.client_email = email.error!;
    }
    if (step >= 2) {
      const desc = validateRequired(form.property_description, 'תיאור נכס');
      if (!desc.isValid) next.property_description = desc.error!;
      const addr = validateRequired(form.exact_address, 'כתובת מדויקת');
      if (!addr.isValid) next.exact_address = addr.error!;
    }
    if (step === 4) {
      const pct = validatePercent(form.commission_percent);
      if (!pct.isValid) next.commission_percent = pct.error!;
      const vd = validatePositiveNumber(form.valid_days, true);
      if (!vd.isValid) next.valid_days = vd.error!;
      const pd = validatePositiveNumber(form.payment_days, true);
      if (!pd.isValid) next.payment_days = pd.error!;
      if (form.price) {
        const pr = validatePositiveNumber(form.price);
        if (!pr.isValid) next.price = pr.error!;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submitAgreement = async () => {
    if (!validateStep(4)) return;
    setSaving(true);
    setErrors({});
    try {
      const payload: SigningLinkFormValues = {
        ...form,
        hidden_details: buildBrokerageHiddenDetailsForCreate(extra),
      };
      const result =
        serverDraftId && user?.id
          ? await (async () => {
              const fin = await finalizeBrokerageAgreementDraft({
                brokerId: user.id,
                brokerName: user.full_name,
                draftId: serverDraftId,
                form: payload,
                extra,
              });
              return {
                token: fin.token,
                linkId: fin.id,
                clientEmail: payload.client_email.trim(),
                clientName: payload.client_name.trim(),
                status: fin.status,
              } satisfies SigningLinkCreateResult;
            })()
          : await onSubmit(payload);
      if (result?.token) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        setCreated(result);
        onLinkCreated?.();
      } else {
        onClose();
      }
    } catch (err) {
      setErrors({ form: (err as Error).message || 'שגיאה ביצירת הקישור' });
    } finally {
      setSaving(false);
    }
  };

  const goNext = () => {
    if (wizardStep < STEPS_LAST) {
      if (wizardStep === 1 && !validateStep(1)) return;
      if (wizardStep === 2 && !validateStep(2)) return;
      if (wizardStep === 4 && !validateStep(4)) return;
      setWizardStep((s) => s + 1);
      return;
    }
    void submitAgreement();
  };

  const sendEmailToClient = async () => {
    if (!created || !onSendEmail) return;
    setEmailSending(true);
    setEmailError(null);
    setEmailAdminDetail(null);
    const result = await onSendEmail(created);
    setEmailSending(false);
    if (!result.sent) {
      setEmailError(result.error ?? 'שליחת המייל נכשלה — הקישור נשאר תקף');
      if (isAdminRole(user?.role) && result.providerDetail) {
        setEmailAdminDetail(result.providerDetail);
      }
      return;
    }
    const sentAt = new Date().toISOString();
    setCreated((c) =>
      c ? { ...c, status: c.status === 'pending' ? 'sent' : c.status, sent_at: sentAt } : c,
    );
  };

  const requestPreviewPdf = async () => {
    if (!created || isDemoMode()) return;
    setPdfLoading(true);
    setPdfError(null);
    try {
      const url = await generateAgreementPdf(created.linkId, { preview: created.status !== 'signed' });
      if (url) setPdfUrl(url);
      else
        setPdfError(
          created.status === 'signed'
            ? 'הפקת המסמך החתום נכשלה — נסו שוב מאוחר יותר.'
            : 'הפקת תצוגה מקדימה אינה זמינה כרגע.',
        );
    } catch {
      setPdfError('הפקת המסמך נכשלה');
    } finally {
      setPdfLoading(false);
    }
  };

  if (created) {
    const statusLabel = SIGNING_STATUS_LABELS[created.status] ?? created.status;
    return (
      <Modal open={open} onClose={onClose} title="קישור לחתימה נוצר" size="lg">
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
            <Check className="h-6 w-6 shrink-0 text-success" />
            <div className="text-sm">
              <p>הקישור פעיל. שליחה ללקוח אינה מתבצעת אוטומטית.</p>
              <p className="mt-1 text-muted-foreground">
                סטטוס: <span className="font-medium text-foreground">{statusLabel}</span>
                {created.clientEmail ? ` · ${created.clientEmail}` : ''}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">קישור לחתימה</p>
            <p className="break-all text-sm font-mono">{signingUrl}</p>
          </div>
          {emailError ? <p className="text-sm text-destructive">{emailError}</p> : null}
          {emailAdminDetail ? (
            <p className="rounded-lg border border-border bg-muted/40 p-2 font-mono text-xs text-muted-foreground">
              פרטי ספק (מנהל): {emailAdminDetail}
            </p>
          ) : null}
          {!isDemoMode() ? (
            <p className="text-xs text-muted-foreground">
              אם שליחת המייל אינה זמינה, השתמשו בהעתקת הקישור או ב-WhatsApp — לא יסומן כנשלח עד שהמייל אומת.
            </p>
          ) : null}
          {pdfError ? <p className="text-sm text-destructive">{pdfError}</p> : null}
          {pdfUrl ? (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
            >
              <FileDown className="h-4 w-4" />
              הורדת PDF
            </a>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {!isDemoMode() ? (
              <Button
                type="button"
                variant="outline"
                disabled={pdfLoading}
                onClick={() => void requestPreviewPdf()}
                className="flex-1 sm:flex-none"
              >
                <FileDown className="h-4 w-4" />
                {pdfLoading ? 'מפיק מסמך…' : 'תצוגה מקדימה (PDF)'}
              </Button>
            ) : null}
            {onSendEmail && created.clientEmail && (
              <Button
                type="button"
                onClick={() => void sendEmailToClient()}
                disabled={emailSending}
                className="flex-1 sm:flex-none"
              >
                <Mail className="h-4 w-4" />
                {emailSending ? 'שולח...' : 'שלח במייל ללקוח'}
              </Button>
            )}
            {form.client_phone ? (
              <Button type="button" variant="outline" onClick={whatsappShare} className="flex-1 sm:flex-none">
                <MessageCircle className="h-4 w-4" />
                פתיחת WhatsApp עם טקסט מוכן
              </Button>
            ) : null}
            <Button type="button" onClick={copyUrl} variant={onSendEmail ? 'outline' : 'default'} className="flex-1 sm:flex-none">
              <Copy className="h-4 w-4" />
              {copied ? 'הועתק!' : 'העתק קישור'}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              סגור
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="הסכם עמלת תיווך — קישור לחתימה" size="lg">
        <BrokerageAgreementSteps
          step={wizardStep}
          form={form}
          extra={extra}
          errors={errors}
          clients={clients}
          clientQuery={clientQuery}
          onClientQuery={setClientQuery}
          onPickClient={(c) => {
            setForm((f) => ({
              ...f,
              client_name: c.full_name,
              client_phone: c.phone ?? f.client_phone,
              client_email: c.email ?? f.client_email,
            }));
          }}
          setField={set}
          setExtra={(p) => setExtra((e) => ({ ...e, ...p }))}
          onBack={() => setWizardStep((s) => Math.max(0, s - 1))}
          onNext={() => {
            if (saving) return;
            goNext();
          }}
        />
        {errors.form ? <p className="mt-2 text-sm text-destructive">{errors.form}</p> : null}
        {serverDraftMsg ? <p className="mt-2 text-sm text-primary">{serverDraftMsg}</p> : null}
        {saving ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {serverDraftId ? 'מסיים הסכם ומפיק קישור…' : 'יוצר קישור…'}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={!user?.id || saving}
            onClick={() => {
              if (!user?.id) return;
              void saveBrokerageAgreementDraft({
                brokerId: user.id,
                brokerName: user.full_name,
                draftId: serverDraftId ?? undefined,
                form,
                extra,
                wizardStep,
              }).then((r) => {
                if (r.error) setServerDraftMsg(r.error);
                else {
                  setServerDraftId(r.id);
                  setServerDraftMsg('טיוטה נשמרה בשרת — ניתן להמשיך מהיסטוריית ההסכמים');
                }
              });
            }}
          >
            שמור טיוטה בשרת
          </Button>
        </div>
    </Modal>
  );
}
