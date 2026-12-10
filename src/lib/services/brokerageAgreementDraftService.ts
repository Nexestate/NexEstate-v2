import type { SigningLink } from '../../types/domain';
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