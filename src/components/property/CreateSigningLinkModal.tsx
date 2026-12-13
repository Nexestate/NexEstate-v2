import { SigningLinkCompletionView } from '../signing/SigningLinkCompletionView';
import type { SigningLink } from '../../types/domain';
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
  loadBrokerageSigningLinkForEdit,
  reviseBrokerageSigningLink,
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
  /** When opened from a managed property, associate the signing link. */
  propertyId?: string;
  /** Edit an existing finalized unsigned link (rotates signing token on save). */
  editSigningLinkId?: string | null;
}

export function CreateSigningLinkModal({
  open,
  onClose,
  resumeDraftId,
  propertyId: _propertyId,
  editSigningLinkId,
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
  const [editPriorToken, setEditPriorToken] = useState<string | null>(null);
  const [inlineEditLinkId, setInlineEditLinkId] = useState<string | null>(null);
  const effectiveEditLinkId = editSigningLinkId ?? inlineEditLinkId;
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
      setEditPriorToken(null);
      setInlineEditLinkId(null);
      return;
    }
    void (async () => {
      if (effectiveEditLinkId && user?.id) {
        const loaded = await loadBrokerageSigningLinkForEdit(user.id, effectiveEditLinkId);
        if (loaded) {
          setForm({ ...DEFAULTS, ...loaded.form });
          setExtra({ ...brokerageExtraDefaults, ...loaded.extra });
          setWizardStep(0);
          setEditPriorToken(loaded.token);
          setServerDraftMsg('עריכת הסכם — שמירה תחליף את קישור החתימה הקודם');
          return;
        }
      }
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
  }, [open, resumeDraftId, effectiveEditLinkId, user?.id]);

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
        effectiveEditLinkId && user?.id && editPriorToken
          ? await (async () => {
              const fin = await reviseBrokerageSigningLink({
                brokerId: user.id,
                brokerName: user.full_name,
                linkId: effectiveEditLinkId,
                priorToken: editPriorToken,
                form: payload,
                extra,
              });
              return {
                token: fin.token,
                linkId: fin.id,
                clientEmail: payload.client_email.trim(),
                clientName: payload.client_name.trim(),
                status: 'pending' as const,
              } satisfies SigningLinkCreateResult;
            })()
          : serverDraftId && user?.id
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
      const result = await generateAgreementPdf(created.linkId, {
        preview: created.status !== 'signed',
        token: created.token,
      });
      if (result.url) {
        setPdfUrl(result.url);
        window.open(result.url, '_blank', 'noopener,noreferrer');
      } else {
        setPdfError(
          result.error ??
            (created.status === 'signed'
              ? 'הפקת המסמך החתום נכשלה — נסו שוב מאוחר יותר.'
              : 'הפקת תצוגה מקדימה אינה זמינה כרגע.'),
        );
      }
    } catch {
      setPdfError('הפקת המסמך נכשלה');
    } finally {
      setPdfLoading(false);
    }
  };

  if (created) {
    return (
      <Modal open={open} onClose={onClose} title="קישור החתימה מוכן" size="lg">
        <SigningLinkCompletionView
          signingUrl={signingUrl}
          ctx={{
            linkId: created.linkId,
            token: created.token,
            clientEmail: created.clientEmail,
            clientName: created.clientName,
            status: created.status,
            sent_at: created.sent_at,
            agreement_type: form.agreement_type,
            property_description: form.property_description,
          }}
          copied={copied}
          onCopy={copyUrl}
          emailError={emailError}
          emailAdminDetail={emailAdminDetail}
          emailSending={emailSending}
          pdfLoading={pdfLoading}
          pdfUrl={pdfUrl}
          pdfError={pdfError}
          showDemoHint={!isDemoMode()}
          onSendEmail={onSendEmail && created.clientEmail ? () => void sendEmailToClient() : undefined}
          onPreviewPdf={!isDemoMode() ? () => void requestPreviewPdf() : undefined}
          onWhatsApp={form.client_phone ? whatsappShare : undefined}
          onEditAgreement={
            created
              ? () => {
                  setEditPriorToken(created.token);
                  setInlineEditLinkId(created.linkId);
                  setCreated(null);
                }
              : undefined
          }
          onClose={onClose}
        />
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={effectiveEditLinkId ? 'עריכת הסכם לחתימה' : 'הסכם עמלת תיווך — קישור לחתימה'}
      size="lg"
    >
        <BrokerageAgreementSteps
          finalizeLabel={effectiveEditLinkId ? 'שמור ועדכן קישור' : undefined}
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
          {effectiveEditLinkId ? null : (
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
          )}
        </div>
    </Modal>
  );
}
