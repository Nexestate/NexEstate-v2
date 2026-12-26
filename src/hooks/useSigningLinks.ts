import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AGREEMENT_TYPE_LABELS } from '../lib/constants';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ensureProfile } from '../lib/services/profilesService';
import { sendSigningLinkEmail } from '../lib/services/edgeFunctions';
import { isDemoMode } from '../lib/services/serviceHelpers';
import { DEMO_SIGNING_LINKS } from '../data/demoData';
import type { SigningLink } from '../types/domain';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export type SigningLinkInsert = Partial<SigningLink> & {
  client_name: string;
  client_phone: string;
  client_email: string;
};

export type CreateLinkResult = { link: SigningLink | null; error?: string | null };

function resolveClientEmail(row: Record<string, unknown>): string | undefined {
  const email =
    (row.recipient_email as string | null) ??
    (row.client_email as string | null) ??
    undefined;
  return email?.trim() || undefined;
}

function generateToken(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function hasSigningTarget(data: SigningLinkInsert): boolean {
  if (data.property_id) return true;
  const description = data.property_description?.trim();
  const address = (data.exact_address ?? data.property_address)?.trim();
  return Boolean(description && address);
}

function buildDocumentTitle(data: SigningLinkInsert): string {
  const agreementType = data.agreement_type || 'exclusive';
  const typeLabel = AGREEMENT_TYPE_LABELS[agreementType] ?? agreementType;
  let title = `הסכם ${typeLabel} — ${data.client_name.trim()}`;
  const propertyDescription = data.property_description?.trim();
  if (propertyDescription) {
    title += ` (${propertyDescription})`;
  }
  return title;
}

function mapRow(row: Record<string, unknown>): SigningLink {
  return {
    id: row.id as string,
    token: row.token as string,
    broker_id: row.broker_id as string | undefined,
    client_name: row.client_name as string,
    client_phone: (row.client_phone as string | null) ?? undefined,
    client_email: resolveClientEmail(row),
    deal_type: (row.deal_type as string | null) ?? undefined,
    agreement_type: (row.agreement_type as string) ?? 'exclusive',
    commission_type: (row.commission_type as string | null) ?? undefined,
    commission_percent: (row.commission_percent as number | null) ?? undefined,
    minimum_commission: (row.minimum_commission as number | null) ?? undefined,
    payment_days: (row.payment_days as number | null) ?? undefined,
    valid_days: (row.valid_days as number | null) ?? undefined,
    property_id: (row.property_id as string | null) ?? undefined,
    property_description: (row.property_description as string | null) ?? undefined,
    property_address: (row.property_address as string | null) ?? undefined,
    exact_address: (row.exact_address as string | null) ?? undefined,
    show_address_before_signing: (row.show_address_before_signing as boolean | null) ?? false,
    price: (row.price as number | null) ?? undefined,
    hidden_details: (row.hidden_details as string | null) ?? undefined,
    status: row.status as SigningLink['status'],
    signed_at: (row.signed_at as string | null) ?? undefined,
    expires_at: (row.expires_at as string | null) ?? undefined,
    pdf_url: (row.pdf_url as string | null) ?? undefined,
    broker_name: (row.broker_name as string | null) ?? undefined,
    document_title: (row.document_title as string | null) ?? undefined,
    created_at: (row.created_at as string | null) ?? undefined,
    sent_at: (row.sent_at as string | null) ?? undefined,
  };
}

export function useSigningLinks() {
  const { user, loading: authLoading } = useAuth();
  const [links, setLinks] = useState<SigningLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLinks = useCallback(async () => {
    if (isDemoMode()) {
      setLinks(DEMO_SIGNING_LINKS);
      setLoading(false);
      return;
    }
    if (!supabase || !user) {
      setLinks([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const { data, error: err } = await supabase
        .from('signing_links')
        .select('*')
        .eq('broker_id', user.id)
        .order('created_at', { ascending: false });

      if (err) throw err;
      setLinks((data ?? []).map((row) => mapRow(row)));
    } catch (e) {
      setError((e as Error).message);
      setLinks([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) void fetchLinks();
  }, [authLoading, fetchLinks]);

  const createLink = async (data: SigningLinkInsert): Promise<CreateLinkResult> => {
    if (isDemoMode()) {
      const token = generateToken();
      const created: SigningLink = {
        id: `sign-${Date.now()}`,
        token,
        client_name: data.client_name,
        client_phone: data.client_phone,
        client_email: data.client_email,
        agreement_type: data.agreement_type || 'exclusive',
        deal_type: data.deal_type || 'sale',
        commission_percent: data.commission_percent ?? 2,
        status: 'pending',
        expires_at: new Date(Date.now() + (data.valid_days ?? 30) * 86400000).toISOString(),
      };
      DEMO_SIGNING_LINKS.unshift(created);
      setLinks([...DEMO_SIGNING_LINKS]);
      return { link: created };
    }

    if (!supabase || !user) return { link: null, error: 'לא מחובר' };

    if (!hasSigningTarget(data)) {
      const msg = 'נדרש תיאור נכס וכתובת מדויקת';
      setError(msg);
      return { link: null, error: msg };
    }

    const clientEmail = data.client_email.trim();
    if (!clientEmail) {
      const msg = 'נדרשת כתובת אימייל ללקוח';
      setError(msg);
      return { link: null, error: msg };
    }

    try {
      await ensureProfile(user.id, user.email, user.full_name, user.role);
    } catch {
      // best-effort profile bootstrap
    }

    const propertyDescription = data.property_description?.trim() || null;
    const exactAddress = (data.exact_address ?? data.property_address)?.trim() || null;

    const validDays = data.valid_days ?? 30;
    const payload = {
      broker_id: user.id,
      client_name: data.client_name,
      client_phone: data.client_phone,
      recipient_email: clientEmail,
      client_email: clientEmail,
      agreement_type: data.agreement_type || 'exclusive',
      commission_percent: data.commission_percent ?? 2,
      valid_days: validDays,
      expires_at: new Date(Date.now() + validDays * 86400000).toISOString(),
      property_id: data.property_id || null,
      deal_type: data.deal_type || 'sale',
      property_description: propertyDescription,
      show_address_before_signing: data.show_address_before_signing ?? false,
      exact_address: exactAddress,
      property_address: exactAddress,
      price: data.price ?? null,
      hidden_details: data.hidden_details || null,
      commission_type: data.commission_type || 'percentage',
      minimum_commission: data.minimum_commission ?? null,
      payment_days: data.payment_days ?? 3,
      broker_name: data.broker_name || user.full_name || null,
      document_title: buildDocumentTitle(data),
      status: 'pending' as const,
    };

    const { data: rpcRow, error: rpcErr } = await supabase.rpc('create_broker_signing_link', {
      p_data: payload,
    });

    if (!rpcErr && rpcRow) {
      await fetchLinks();
      return { link: mapRow(rpcRow as Record<string, unknown>), error: null };
    }

    const rpcUnavailable =
      rpcErr?.code === '42883' ||
      rpcErr?.code === 'PGRST202' ||
      (rpcErr?.message?.includes('create_broker_signing_link') ?? false);

    if (rpcErr && !rpcUnavailable) {
      setError(rpcErr.message);
      return { link: null, error: rpcErr.message };
    }

    const { data: created, error: err } = await supabase
      .from('signing_links')
      .insert(payload)
      .select()
      .single();

    if (err) {
      setError(err.message);
      return { link: null, error: err.message };
    }

    await fetchLinks();
    return { link: mapRow(created) };
  };

  const updateLink = async (id: string, updates: Partial<SigningLink>): Promise<boolean> => {
    if (isDemoMode()) {
      const idx = DEMO_SIGNING_LINKS.findIndex((l) => l.id === id);
      if (idx >= 0) Object.assign(DEMO_SIGNING_LINKS[idx], updates);
      setLinks([...DEMO_SIGNING_LINKS]);
      return true;
    }
    if (!supabase) return false;

    const { data, error: err } = await supabase.from('signing_links').update(updates).eq('id', id).select('id').maybeSingle();
    if (err || !data) {
      setError(err?.message ?? 'הקישור לא עודכן. בדקו את הסטטוס ואת הרשאות הגישה.');
      return false;
    }
    await fetchLinks();
    return true;
  };

  const deleteLink = async (id: string): Promise<boolean> => {
    if (isDemoMode()) {
      const idx = DEMO_SIGNING_LINKS.findIndex((l) => l.id === id);
      if (idx >= 0) DEMO_SIGNING_LINKS.splice(idx, 1);
      setLinks([...DEMO_SIGNING_LINKS]);
      return true;
    }
    if (!supabase) return false;
    const { data, error: err } = await supabase.from('signing_links').delete().eq('id', id).select('id').maybeSingle();
    if (err || !data) return false;
    await fetchLinks();
    return true;
  };

  const cancelLink = async (id: string): Promise<boolean> => {
    return updateLink(id, { status: 'revoked' });
  };

  const markAsSent = async (id: string): Promise<boolean> => {
    return updateLink(id, { status: 'sent' });
  };

  const emailSigningLink = async (
    link: Pick<SigningLink, 'id' | 'token' | 'client_email' | 'client_name' | 'broker_name' | 'status'>,
  ): Promise<{ sent: boolean; error?: string; providerDetail?: string }> => {
    const email = link.client_email?.trim();
    if (!email) return { sent: false, error: 'חסר אימייל ללקוח' };

    const signingUrl = `${window.location.origin}/sign/${link.token}`;
    const result = await sendSigningLinkEmail({
      signingLinkId: link.id,
      recipientEmail: email,
      recipientName: link.client_name,
      signingUrl,
      brokerName: link.broker_name ?? user?.full_name,
    });
    if (!result.sent) {
      return {
        sent: false,
        error: result.error,
        providerDetail: result.providerDetail,
      };
    }

    await fetchLinks();
    return { sent: true };
  };

  const getPublicLink = async (token: string): Promise<SigningLink | null> => {
    if (isDemoMode() || !isSupabaseConfigured) {
      return DEMO_SIGNING_LINKS.find((l) => l.token === token) ?? null;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/get-signing-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ token }),
      });

      if (!response.ok) {
        if (!supabase) return null;
        const { data } = await supabase.rpc('get_signing_link_public_by_token', { p_token: token });
        const row = Array.isArray(data) ? data[0] : data;
        return row ? mapRow(row as Record<string, unknown>) : null;
      }

      const data = await response.json();
      return data.link ? mapRow(data.link) : null;
    } catch {
      return null;
    }
  };

  const completeSignature = async (
    token: string,
    signatureData: {
      client_name: string;
      client_phone: string;
      client_email?: string;
      signature_data: string;
      signer_id_number?: string;
      signer_company_name?: string;
      signer_address?: string;
    },
  ): Promise<SigningLink | null> => {
    if (isDemoMode()) {
      const link = DEMO_SIGNING_LINKS.find((l) => l.token === token);
      if (link) {
        link.status = 'signed';
        link.signed_at = new Date().toISOString();
        link.client_name = signatureData.client_name;
        link.client_phone = signatureData.client_phone;
      }
      return link ?? null;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/complete-signing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ token, ...signatureData }),
      });

      if (!response.ok) {
        if (!supabase) return null;
        const { data, error: err } = await supabase.rpc('complete_signing_by_token', {
          p_token: token,
          p_client_name: signatureData.client_name,
          p_client_phone: signatureData.client_phone,
          p_client_email: signatureData.client_email ?? null,
          p_signature_data: { image: signatureData.signature_data },
          p_signer_id_number: signatureData.signer_id_number ?? null,
          p_signer_company_name: signatureData.signer_company_name ?? null,
          p_signer_address: signatureData.signer_address ?? null,
        });
        if (err || !data) return null;
        return getPublicLink(token);
      }

      const data = await response.json();
      return data.data ? ({ ...data.data, token } as SigningLink) : null;
    } catch {
      return null;
    }
  };

  const getStats = () => {
    const pending = links.filter((l) => l.status === 'pending').length;
    const signed = links.filter((l) => l.status === 'signed').length;
    const expired = links.filter((l) => l.status === 'expired').length;
    const sent = links.filter((l) => l.status === 'sent').length;
    return { pending, signed, expired, sent, total: links.length };
  };

  return {
    links,
    loading,
    error,
    fetchLinks,
    createLink,
    updateLink,
    deleteLink,
    cancelLink,
    markAsSent,
    emailSigningLink,
    getPublicLink,
    completeSignature,
    getStats,
    generateToken,
  };
}
