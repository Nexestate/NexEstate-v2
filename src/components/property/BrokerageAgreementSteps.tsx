import type { Client } from '../../types/domain';
import { COMMISSION_TYPE_LABELS, TRANSACTION_DEAL_TYPES, computeBrokerageCommissionPreview, type CommissionType, type VatMode } from '../../lib/brokerageCommission';
import { AGREEMENT_TYPE_LABELS } from '../../lib/constants';
import {
  BROKERAGE_CLAUSE_EDITOR_HINT,
  BROKERAGE_CLAUSE_LEGAL_NOTICE,
  defaultClausesForDeal,
} from '../../lib/brokerageAgreementClauses';
import { MoneyInput } from '../ui/MoneyInput';
import type { SigningLinkFormValues } from './CreateSigningLinkModal';
import { Input } from '../ui/Input';
import { WizardStepChrome } from '../ui/WizardStepChrome';

const SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

const STEPS = [
  'סוג העסקה',
  'לקוח',
  'נכס',
  'תנאי עסקה',
  'עמלה',
  'סעיפי הסכם',
  'תצוגה מקדימה',
] as const;

const STEP_ACTIONS = [
  'בחרו סוג עסקה והסכם תיווך — השדות למטה פעילים.',
  'הזינו או בחרו לקוח מהרשימה.',
  'תארו את הנכס והכתובת המדויקת.',
  'מלאו מחיר ותנאים (אם רלוונטי).',
  'הגדירו עמלה ומע״מ.',
  'ערכו סעיפים סטנדרטיים לפני שליחה.',
  'בדקו סיכום ולחצו ליצירת קישור.',
] as const;

type ExtraFields = {
  vat_mode: VatMode;
  commission_rent_months: string;
  agreement_clauses: string;
};

type Props = {
  step: number;
  form: SigningLinkFormValues;
  extra: ExtraFields;
  errors: Record<string, string>;
  clients: Client[];
  clientQuery: string;
  onClientQuery: (v: string) => void;
  onPickClient: (c: Client) => void;
  setField: (key: keyof SigningLinkFormValues, value: string | boolean) => void;
  setExtra: (patch: Partial<ExtraFields>) => void;
  onBack: () => void;
  onNext: () => void;
  finalizeLabel?: string;
};

export function BrokerageAgreementSteps({
  step,
  form,
  extra,
  errors,
  clients,
  clientQuery,
  onClientQuery,
  onPickClient,
  setField,
  setExtra,
  onBack,
  onNext,
  finalizeLabel = 'צור קישור לחתימה',
}: Props) {
  const preview = computeBrokerageCommissionPreview({
    commissionType: form.commission_type as CommissionType,
    commissionPercent: Number(form.commission_percent) || 0,
    fixedAmount: Number(form.minimum_commission) || 0,
    rentMonths: Number(extra.commission_rent_months) || 0,
    monthlyRent: Number(form.price) || 0,
    dealPrice: Number(form.price) || 0,
    vatMode: extra.vat_mode,
  });

  const filteredClients = clients.filter((c) => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return true;
    return [c.full_name, c.phone, c.email, c.notes].some((v) => v?.toLowerCase().includes(q));
  });

  return (
    <WizardStepChrome
      stepIndex={step}
      steps={STEPS}
      onBack={onBack}
      onNext={onNext}
      backDisabled={step === 0}
      stepAction={STEP_ACTIONS[step]}
      nextLabel={step >= STEPS.length - 1 ? finalizeLabel : 'המשך'}
    >
      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2 -mt-1">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-sm font-medium">סוג עסקה</label>
            <select
              className={SELECT_CLASS}
              value={form.deal_type}
              onChange={(e) => setField('deal_type', e.target.value)}
            >
              {TRANSACTION_DEAL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">סוג הסכם תיווך</label>
            <select
              className={SELECT_CLASS}
              value={form.agreement_type}
              onChange={(e) => setField('agreement_type', e.target.value)}
            >
              {Object.entries(AGREEMENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <Input label="חיפוש לקוח (שם / טלפון / אימייל)" value={clientQuery} onChange={(e) => onClientQuery(e.target.value)} />
          <div className="max-h-40 space-y-2 overflow-y-auto rounded-xl border border-border p-2">
            {filteredClients.slice(0, 12).map((c) => (
              <button
                key={c.id}
                type="button"
                className="flex w-full flex-col rounded-lg px-3 py-2 text-start text-sm hover:bg-muted/60"
                onClick={() => onPickClient(c)}
              >
                <span className="font-medium">{c.full_name}</span>
                <span className="text-xs text-muted-foreground">
                  {[c.phone, c.email].filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
            {filteredClients.length === 0 ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">לא נמצאו לקוחות — מלאו ידנית למטה.</p>
            ) : null}
          </div>
          <Input label="שם מלא" value={form.client_name} onChange={(e) => setField('client_name', e.target.value)} error={errors.client_name} required />
          <Input label="טלפון" value={form.client_phone} onChange={(e) => setField('client_phone', e.target.value)} error={errors.client_phone} required />
          <Input label="אימייל" type="email" value={form.client_email} onChange={(e) => setField('client_email', e.target.value)} error={errors.client_email} required />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">פרטי הנכס לעסקה זו בלבד — לא נמשכים מכרטיס נכס מנוהל.</p>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">תיאור נכס *</label>
            <textarea
              className="min-h-20 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
              value={form.property_description}
              onChange={(e) => setField('property_description', e.target.value)}
            />
            {errors.property_description ? <p className="text-sm text-destructive">{errors.property_description}</p> : null}
          </div>
          <Input label="כתובת מדויקת" value={form.exact_address} onChange={(e) => setField('exact_address', e.target.value)} error={errors.exact_address} required />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.show_address_before_signing}
              onChange={(e) => setField('show_address_before_signing', e.target.checked)}
            />
            הצג כתובת לפני חתימה
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <MoneyInput
            label="מחיר / שווי עסקה"
            value={form.price}
            onChange={(v) => setField('price', v)}
            error={errors.price}
          />
          <Input label="ימי תוקף" value={form.valid_days} onChange={(e) => setField('valid_days', e.target.value)} error={errors.valid_days} required />
          <Input label="ימי תשלום לאחר חתימה" value={form.payment_days} onChange={(e) => setField('payment_days', e.target.value)} error={errors.payment_days} required />
        </div>
      )}

      {step === 4 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-sm font-medium">סוג עמלה</label>
            <select
              className={SELECT_CLASS}
              value={form.commission_type}
              onChange={(e) => setField('commission_type', e.target.value)}
            >
              {Object.entries(COMMISSION_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <Input label="% עמלה" value={form.commission_percent} onChange={(e) => setField('commission_percent', e.target.value)} error={errors.commission_percent} />
          <MoneyInput
            label="סכום קבוע / מינימום"
            value={form.minimum_commission}
            onChange={(v) => setField('minimum_commission', v)}
          />
          <Input
            label="מספר חודשי שכירות (אם רלוונטי)"
            value={extra.commission_rent_months}
            onChange={(e) => setExtra({ commission_rent_months: e.target.value })}
          />
          <div className="space-y-1.5">
            <label className="text-sm font-medium">מע״מ</label>
            <select
              className={SELECT_CLASS}
              value={extra.vat_mode}
              onChange={(e) => setExtra({ vat_mode: e.target.value as VatMode })}
            >
              <option value="including">כולל מע״מ</option>
              <option value="excluding">לפני מע״מ</option>
              <option value="exempt">פטור</option>
            </select>
          </div>
          <div className="sm:col-span-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
            {preview.summary}
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{BROKERAGE_CLAUSE_EDITOR_HINT}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted"
              onClick={() => setExtra({ agreement_clauses: defaultClausesForDeal(form.deal_type) })}
            >
              טען סעיפים סטנדרטיים
            </button>
          </div>
          <textarea
            className="min-h-48 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm leading-relaxed"
            value={extra.agreement_clauses}
            onChange={(e) => setExtra({ agreement_clauses: e.target.value })}
            aria-label="סעיפי הסכם"
          />
          <p className="text-[11px] leading-relaxed text-muted-foreground">{BROKERAGE_CLAUSE_LEGAL_NOTICE}</p>
        </div>
      )}

      {step === 6 && (
        <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4 text-sm">
          <p>
            <strong>עסקה:</strong> {TRANSACTION_DEAL_TYPES.find((t) => t.value === form.deal_type)?.label ?? form.deal_type}
          </p>
          <p>
            <strong>לקוח:</strong> {form.client_name} · {form.client_phone} · {form.client_email}
          </p>
          <p>
            <strong>נכס:</strong> {form.property_description} — {form.exact_address}
          </p>
          <p>
            <strong>עמלה:</strong> {preview.summary}
          </p>
          {extra.agreement_clauses.trim() ? (
            <p className="whitespace-pre-wrap text-xs text-muted-foreground">
              {extra.agreement_clauses.slice(0, 400)}
              {extra.agreement_clauses.length > 400 ? '…' : ''}
            </p>
          ) : null}
        </div>
      )}
    </WizardStepChrome>
  );
}

export const brokerageExtraDefaults = {
  vat_mode: 'including' as VatMode,
  commission_rent_months: '1',
  agreement_clauses: defaultClausesForDeal('sale'),
};