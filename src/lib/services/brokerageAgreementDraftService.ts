import type { SigningLink } from '../../types/domain';
import { AGREEMENT_TYPE_LABELS } from '../constants';
import { supabase } from '../supabase';
import { isDemoMode, requireSupabase } from './serviceHelpers';
import type { SigningLinkFormValues } from '../../components/property/CreateSigningLinkModal';
import { brokerageExtraDefaults } from '../../components/property/BrokerageAgreementSteps';

const DRAFT_MARKER = '"isBrokerageDraft":true';

export type BrokerageDraftEnvelope = {
  v: 1;
  isBrokerageDraft: true;
  form: SigningLinkFormValues;
  extra: typeof brokerageExtraDefaults;
  wizardStep: number;
  sendStatus: 'none' | 'sent' | 'failed';
  pdfStatus: 'none' | 'ready' | 'generated' | 'failed';
  updatedAt: string;
};

export function parseBrokerageDraft(hidden: string | null | undefined): BrokerageDraftEnvelope | null {
  if (!hidden?.includes('isBrokerageDraft')) return null;
  try {
    const parsed = JSON.parse(hidden) as BrokerageDraftEnvelope;
    if (parsed?.isBrokerageDraft) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function isBrokerageDraftLink(link: Pick<SigningLink, 'hidden_details' | 'status' | 'signed_at'>): boolean {
  if (link.signed_at) return false;
  return Boolean(parseBrokerageDraft(link.hidden_details));
}

function draftEmail(brokerId: string, draftId?: string): string {
  const slug = draftId?.slice(0, 8) ?? 'new';
  return `draft+${brokerId.slice(0, 8)}+${slug}@draft.nexestate.local`;
}

function buildHidden(form: SigningLinkFormValues, extra: typeof brokerageExtraDefaults, step: number): string {
  const env: BrokerageDraftEnvelope = {
    v: 1,
    isBrokerageDraft: true,
    form,
    extra,
    wizardStep: step,
    sendStatus: 'none',
    pdfStatus: 'none',
    updatedAt: new Date().toISOString(),
  };
  return JSON.stringify(env);
}

export async function saveBrokerageAgreementDraft(input: {
  brokerId: string;
  brokerName?: string | null;
  draftId?: string;
  form: SigningLinkFormValues;
  extra: typeof brokerageExtraDefaults;
  wizardStep: number;
}): Promise<{ id: string; error?: string }> {
  if (isDemoMode()) {
    return { id: input.draftId ?? `demo-draft-${Date.now()}` };
  }
  const client = requireSupabase();
  const hidden_details = buildHidden(input.form, input.extra, input.wizardStep);
  const row = {
    broker_id: input.brokerId,
    client_name: input.form.client_name.trim() || 'טיוטה',
    client_phone: input.form.client_phone.trim() || '—',
    recipient_email: draftEmail(input.brokerId, input.draftId),
    client_email: draftEmail(input.brokerId, input.draftId),
    agreement_type: input.form.agreement_type || 'exclusive',
    deal_type: input.form.deal_type || 'sale',
    commission_percent: Number(input.form.commission_percent) || 2,
    property_description: input.form.property_description.trim() || 'טיוטת הסכם',
    exact_address: input.form.exact_address.trim() || '—',
    property_address: input.form.exact_address.trim() || '—',
    hidden_details,
    status: 'pending' as const,
    broker_name: input.brokerName ?? null,
    document_title: '[טיוטה] הסכם תיווך',
  };

  if (input.draftId) {
    const { error } = await client.from('signing_links').update(row).eq('id', input.draftId).eq('broker_id', input.brokerId);
    if (error) return { id: input.draftId, error: error.message };
    return { id: input.draftId };
  }

  const token = `draft-${Math.random().toString(36).slice(2, 10)}`;
  const { data, error } = await client
    .from('signing_links')
    .insert({ ...row, token })
    .select('id')
    .single();
  if (error || !data) return { id: '', error: error?.message ?? 'שמירת טיוטה נכשלה' };
  return { id: data.id as string };
}

export async function fetchBrokerageDraftById(
  brokerId: string,
  draftId: string,
): Promise<(BrokerageDraftEnvelope & { draftId: string }) | null> {
  if (isDemoMode() || !supabase) return null;
  const { data, error } = await supabase
    .from('signing_links')
    .select('id, broker_id, hidden_details')
    .eq('id', draftId)
    .eq('broker_id', brokerId)
    .maybeSingle();
  if (error || !data) return null;
  const env = parseBrokerageDraft(data.hidden_details as string);
  if (!env) return null;
  return { ...env, draftId: data.id as string };
}

export async function deleteBrokerageDraft(brokerId: string, draftId: string): Promise<void> {
  if (isDemoMode() || !supabase) return;
  const { error } = await supabase.from('signing_links').delete().eq('id', draftId).eq('broker_id', brokerId);
  if (error) throw new Error(error.message);
}

function parseMoneyFieldNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function generateSigningToken(length = 16): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function buildFinalDocumentTitle(form: SigningLinkFormValues): string {
  const agreementType = form.agreement_type || 'exclusive';
  const typeLabel = AGREEMENT_TYPE_LABELS[agreementType] ?? agreementType;
  let title = `הסכם ${typeLabel} — ${form.client_name.trim()}`;
  const propertyDescription = form.property_description.trim();
  if (propertyDescription) {
    title += ` · ${propertyDescription.slice(0, 60)}${propertyDescription.length > 60 ? '…' : ''}`;
  }
  return title;
}

/** Persist wizard metadata + edited clauses for direct create and draft finalize paths. */
export function buildBrokerageHiddenDetailsForCreate(
  extra: typeof brokerageExtraDefaults,
  opts?: { draftId?: string },
): string {
  const body: Record<string, unknown> = {
    vat_mode: extra.vat_mode,
    commission_rent_months: extra.commission_rent_months,
    agreement_clauses: extra.agreement_clauses,
    wizard_version: 3,
  };
  if (opts?.draftId) {
    body.finalized_from_draft = opts.draftId;
    body.finalized_at = new Date().toISOString();
  }
  return JSON.stringify(body);
}

function buildFinalizedHidden(extra: typeof brokerageExtraDefaults, draftId: string): string {
  return buildBrokerageHiddenDetailsForCreate(extra, { draftId });
}

/** Convert server draft row to live signing link (same id — no duplicate insert). Idempotent if already finalized. */
export async function finalizeBrokerageAgreementDraft(input: {
  brokerId: string;
  brokerName?: string | null;
  draftId: string;
  form: SigningLinkFormValues;
  extra: typeof brokerageExtraDefaults;
}): Promise<{ id: string; token: string; status: SigningLink['status']; alreadyFinalized: boolean }> {
  if (isDemoMode()) {
    return {
      id: input.draftId,
      token: generateSigningToken(),
      status: 'pending',
      alreadyFinalized: false,
    };
  }
  const client = requireSupabase();
  const { data: row, error: fetchErr } = await client
    .from('signing_links')
    .select('id, token, hidden_details, status, signed_at')
    .eq('id', input.draftId)
    .eq('broker_id', input.brokerId)
    .maybeSingle();
  if (fetchErr || !row) throw new Error('טיוטה לא נמצאה');

  if (!parseBrokerageDraft(row.hidden_details as string)) {
    const token = String(row.token ?? '');
    if (token.startsWith('draft-')) throw new Error('טיוטה פגומה — פנו לתמיכה');
    return {
      id: row.id as string,
      token,
      status: (row.status as SigningLink['status']) ?? 'pending',
      alreadyFinalized: true,
    };
  }
  if (row.signed_at) throw new Error('לא ניתן לשנות הסכם שכבר נחתם');

  const clientEmail = input.form.client_email.trim();
  if (!clientEmail || clientEmail.includes('@draft.nexestate.local')) {
    throw new Error('נדרשת כתובת אימייל ללקוח לפני הפקת ההסכם');
  }

  const validDays = Number(input.form.valid_days) || 30;
  const token = generateSigningToken();
  const update = {
    client_name: input.form.client_name.trim(),
    client_phone: input.form.client_phone.trim(),
    recipient_email: clientEmail,
    client_email: clientEmail,
    agreement_type: input.form.agreement_type || 'exclusive',
    deal_type: input.form.deal_type || 'sale',
    commission_percent: Number(input.form.commission_percent) || 2,
    commission_type: input.form.commission_type || 'percentage',
    minimum_commission: input.form.minimum_commission ? Number(input.form.minimum_commission) : null,
    valid_days: validDays,
    payment_days: Number(input.form.payment_days) || 3,
    expires_at: new Date(Date.now() + validDays * 86_400_000).toISOString(),
    property_description: input.form.property_description.trim(),
    exact_address: input.form.exact_address.trim(),
    property_address: input.form.exact_address.trim(),
    show_address_before_signing: input.form.show_address_before_signing,
    price: parseMoneyFieldNumber(input.form.price),
    hidden_details: buildFinalizedHidden(input.extra, input.draftId),
    broker_name: input.brokerName ?? null,
    document_title: buildFinalDocumentTitle(input.form),
    token,
    status: 'pending' as const,
  };

  const { error } = await client
    .from('signing_links')
    .update(update)
    .eq('id', input.draftId)
    .eq('broker_id', input.brokerId)
    .is('signed_at', null);
  if (error) throw new Error(error.message);
  return { id: input.draftId, token, status: 'pending', alreadyFinalized: false };
}

export type BrokerageFinalizedDetails = {
  vat_mode?: string;
  commission_rent_months?: string;
  agreement_clauses?: string;
  wizard_version?: number;
  content_revision?: number;
  superseded_tokens?: string[];
  revised_at?: string;
};

export function parseBrokerageFinalizedDetails(
  hidden: string | null | undefined,
): BrokerageFinalizedDetails | null {
  if (!hidden || hidden.includes('isBrokerageDraft')) return null;
  try {
    return JSON.parse(hidden) as BrokerageFinalizedDetails;
  } catch {
    return null;
  }
}

/** Revise a finalized (non-draft) unsigned link: rotate token and invalidate prior signing URL. */
export async function reviseBrokerageSigningLink(input: {
  brokerId: string;
  brokerName?: string | null;
  linkId: string;
  priorToken: string;
  form: SigningLinkFormValues;
  extra: typeof brokerageExtraDefaults;
}): Promise<{ id: string; token: string }> {
  if (isDemoMode()) {
    return { id: input.linkId, token: generateSigningToken() };
  }
  const client = requireSupabase();
  const { data: row, error: fetchErr } = await client
    .from('signing_links')
    .select('id, token, hidden_details, status, signed_at')
    .eq('id', input.linkId)
    .eq('broker_id', input.brokerId)
    .maybeSingle();
  if (fetchErr || !row) throw new Error('הסכם לא נמצא');
  if (row.signed_at) throw new Error('לא ניתן לערוך הסכם שנחתם');
  if (parseBrokerageDraft(row.hidden_details as string)) {
    throw new Error('ערכו טיוטה דרך המשך עריכה');
  }

  const currentToken = String((row as { token?: string }).token ?? '');
  if (!currentToken || currentToken !== input.priorToken) {
    throw new Error('הסכם עודכן במקביל — סגרו ופתחו מחדש לעריכה');
  }

  const prevMeta = parseBrokerageFinalizedDetails(row.hidden_details as string) ?? {};
  const superseded = [...(prevMeta.superseded_tokens ?? []), input.priorToken];
  const baseHidden = JSON.parse(
    buildBrokerageHiddenDetailsForCreate(input.extra),
  ) as Record<string, unknown>;
  const hidden_details = JSON.stringify({
    ...baseHidden,
    content_revision: (prevMeta.content_revision ?? 1) + 1,
    superseded_tokens: superseded,
    revised_at: new Date().toISOString(),
  });

  const validDays = Number(input.form.valid_days) || 30;
  const token = generateSigningToken();
  const clientEmail = input.form.client_email.trim();
  const update = {
    client_name: input.form.client_name.trim(),
    client_phone: input.form.client_phone.trim(),
    recipient_email: clientEmail,
    client_email: clientEmail,
    agreement_type: input.form.agreement_type || 'exclusive',
    deal_type: input.form.deal_type || 'sale',
    commission_percent: Number(input.form.commission_percent) || 2,
    commission_type: input.form.commission_type || 'percentage',
    minimum_commission: input.form.minimum_commission ? Number(input.form.minimum_commission) : null,
    valid_days: validDays,
    payment_days: Number(input.form.payment_days) || 3,
    expires_at: new Date(Date.now() + validDays * 86_400_000).toISOString(),
    property_description: input.form.property_description.trim(),
    exact_address: input.form.exact_address.trim(),
    property_address: input.form.exact_address.trim(),
    show_address_before_signing: input.form.show_address_before_signing,
    price: parseMoneyFieldNumber(input.form.price),
    hidden_details,
    broker_name: input.brokerName ?? null,
    document_title: buildFinalDocumentTitle(input.form),
    token,
    status: 'pending' as const,
    pdf_url: null,
  };

  const { data: revised, error } = await client
    .from('signing_links')
    .update(update)
    .eq('id', input.linkId)
    .eq('broker_id', input.brokerId)
    .eq('token', input.priorToken)
    .is('signed_at', null)
    .select('id, token')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!revised?.token) {
    throw new Error('הסכם עודכן במקביל — סגרו ופתחו מחדש לעריכה');
  }
  return { id: input.linkId, token: revised.token as string };
}

export async function loadBrokerageSigningLinkForEdit(
  brokerId: string,
  linkId: string,
): Promise<{
  form: SigningLinkFormValues;
  extra: typeof brokerageExtraDefaults;
  token: string;
  status: SigningLink['status'];
} | null> {
  if (isDemoMode() || !supabase) return null;
  const { data: row, error } = await supabase
    .from('signing_links')
    .select('*')
    .eq('id', linkId)
    .eq('broker_id', brokerId)
    .maybeSingle();
  if (error || !row) return null;
  if (row.signed_at) return null;
  const meta = parseBrokerageFinalizedDetails(row.hidden_details as string);
  const form: SigningLinkFormValues = {
    client_name: String(row.client_name ?? ''),
    client_phone: String(row.client_phone ?? ''),
    client_email: String(row.client_email ?? row.recipient_email ?? ''),
    deal_type: String(row.deal_type ?? 'sale'),
    agreement_type: String(row.agreement_type ?? 'exclusive'),
    property_description: String(row.property_description ?? ''),
    exact_address: String(row.exact_address ?? row.property_address ?? ''),
    show_address_before_signing: Boolean(row.show_address_before_signing),
    price: row.price != null ? String(row.price) : '',
    hidden_details: String(row.hidden_details ?? ''),
    commission_type: String(row.commission_type ?? 'percentage'),
    commission_percent: row.commission_percent != null ? String(row.commission_percent) : '2',
    minimum_commission: row.minimum_commission != null ? String(row.minimum_commission) : '',
    valid_days: row.valid_days != null ? String(row.valid_days) : '30',
    payment_days: row.payment_days != null ? String(row.payment_days) : '3',
  };
  const extra = {
    ...brokerageExtraDefaults,
    vat_mode: (meta?.vat_mode as typeof brokerageExtraDefaults.vat_mode) ?? brokerageExtraDefaults.vat_mode,
    commission_rent_months: meta?.commission_rent_months ?? brokerageExtraDefaults.commission_rent_months,
    agreement_clauses: meta?.agreement_clauses ?? brokerageExtraDefaults.agreement_clauses,
  };
  return {
    form,
    extra,
    token: String(row.token),
    status: (row.status as SigningLink['status']) ?? 'pending',
  };
}

export async function fetchBrokerageDrafts(brokerId: string): Promise<SigningLink[]> {
  if (isDemoMode() || !supabase) return [];
  const { data, error } = await supabase
    .from('signing_links')
    .select('*')
    .eq('broker_id', brokerId)
    .order('updated_at', { ascending: false });
  if (error) return [];
  return (data ?? [])
    .filter((row) => String(row.hidden_details ?? '').includes(DRAFT_MARKER))
    .map((row) => row as SigningLink);
}