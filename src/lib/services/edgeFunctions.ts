import { getSupabaseProjectUrl } from '../supabase';
import { isDemoMode, requireSupabase, throwIfError, ServiceError } from './serviceHelpers';

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

type EdgePayload = Record<string, unknown>;

function functionsBaseUrl(): string {
  const base = getSupabaseProjectUrl();
  if (!base) {
    throw new ServiceError('Supabase URL אינו מוגדר', 'SUPABASE_NOT_CONFIGURED');
  }
  return `${base}/functions/v1`;
}

function pickErrorMessage(body: EdgePayload | undefined, fallback?: string): string {
  if (body && typeof body.error === 'string' && body.error.trim()) return body.error.trim();
  return fallback?.trim() || 'Edge function failed';
}

/** Invoke a Supabase Edge Function with the user's session JWT when available. */
export async function invokeEdgeFunction<T = EdgePayload>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (isDemoMode()) {
    return { success: true, demo: true } as unknown as T;
  }

  const client = requireSupabase();
  const {
    data: { session },
  } = await client.auth.getSession();
  const authToken = session?.access_token ?? SUPABASE_ANON_KEY;

  const { data, error } = await client.functions.invoke<T>(name, {
    body,
    headers: { Authorization: `Bearer ${authToken}` },
  });

  if (!error && data !== null && data !== undefined) {
    const asRecord = data as EdgePayload;
    if (asRecord.success === false) {
      throw new ServiceError(pickErrorMessage(asRecord), (asRecord.code as string) || 'EDGE_FUNCTION');
    }
    return data as T;
  }

  const res = await fetch(`${functionsBaseUrl()}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => ({}))) as T & EdgePayload;
  if (!res.ok) {
    throw new ServiceError(
      pickErrorMessage(payload, error?.message),
      (payload.code as string) || 'EDGE_FUNCTION',
    );
  }

  if (payload.success === false) {
    throw new ServiceError(pickErrorMessage(payload), (payload.code as string) || 'EDGE_FUNCTION');
  }

  return payload as T;
}

export type NotifyShareResult = {
  sent: boolean;
  error?: string;
  emailId?: string;
};

export async function notifyShare(payload: {
  recipientEmail: string;
  recipientName?: string;
  sharedByUserId: string;
  entityType: string;
  entityId: string;
  entityName: string;
  permissionLevel: string;
  isInvitation?: boolean;
  intendedRole?: string;
}): Promise<NotifyShareResult> {
  if (isDemoMode()) {
    return { sent: true };
  }

  const data = await invokeEdgeFunction<{
    success?: boolean;
    warning?: string;
    error?: string;
    emailId?: string;
  }>('notify-share', payload);

  if (data.success === false || data.warning) {
    return { sent: false, error: data.warning || data.error || 'שליחת המייל נכשלה' };
  }

  if (data.error) {
    return { sent: false, error: data.error };
  }

  return { sent: true, emailId: data.emailId };
}

export type SendSigningLinkEmailResult = {
  sent: boolean;
  error?: string;
  code?: string;
  /** Shown only to admin/superadmin in UI when present */
  providerDetail?: string;
};

export async function sendSigningLinkEmail(input: {
  signingLinkId: string;
  recipientEmail?: string;
  recipientName: string;
  signingUrl: string;
  brokerName?: string;
}): Promise<SendSigningLinkEmailResult> {
  if (isDemoMode()) return { sent: true };

  try {
    const data = await invokeEdgeFunction<{
      success?: boolean;
      error?: string;
      code?: string;
      providerDetail?: string;
      emailId?: string;
    }>('send-signing-link', {
      signingLinkId: input.signingLinkId,
      signingUrl: input.signingUrl,
    });

    if (data.success === false) {
      return {
        sent: false,
        error: data.error || 'שליחת המייל נכשלה',
        code: data.code,
        providerDetail: data.providerDetail,
      };
    }

    return { sent: true };
  } catch (err) {
    const message = err instanceof ServiceError ? err.message : (err as Error).message;
    return {
      sent: false,
      error: message || 'שליחת המייל נכשלה',
      code: err instanceof ServiceError ? err.code : undefined,
    };
  }
}

export async function generateAgreementPdf(
  signingLinkId: string,
  opts?: { preview?: boolean; forceRegenerate?: boolean },
): Promise<string | null> {
  if (isDemoMode()) return null;
  try {
    const data = await invokeEdgeFunction<{ success?: boolean; pdfUrl?: string }>(
      'generate-agreement-pdf',
      {
        signingLinkId,
        mode: opts?.preview ? 'preview' : 'signed',
        forceRegenerate: opts?.forceRegenerate,
      },
    );
    return data.pdfUrl ?? null;
  } catch (err) {
    console.warn('generate-agreement-pdf failed:', err);
    return null;
  }
}

// silence unused import if tree-shaken oddly
void throwIfError;