import { getSupabaseProjectUrl } from '../supabase';
import { isDemoMode, requireSupabase, throwIfError, ServiceError } from './serviceHelpers';

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

type EdgePayload = Record<string, unknown>;

function functionsBaseUrl(): string {
  const base = getSupabaseProjectUrl();
  if (!base) {
    throw new ServiceError('החיבור לשרת אינו זמין כרגע.', 'SUPABASE_NOT_CONFIGURED');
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

/** The server derives recipient, property and sender from the named invite or share. */
export async function notifyShare(payload: { inviteId: string } | { shareId: string }): Promise<NotifyShareResult> {
  if (isDemoMode()) {
    return { sent: true };
  }

  try {
    const data = await invokeEdgeFunction<{ success?: boolean; duplicate?: boolean }>('notify-share', payload);
    if (data.duplicate) return { sent: false, error: NOTIFY_SHARE_ERRORS.duplicate };
    return { sent: true };
  } catch (err) {
    const code = err instanceof ServiceError ? err.code : undefined;
    return { sent: false, error: NOTIFY_SHARE_ERRORS[code ?? ''] ?? NOTIFY_SHARE_ERRORS.email_not_sent };
  }
}

const NOTIFY_SHARE_ERRORS: Record<string, string> = {
  email_not_sent: 'שירות הדוא"ל אינו זמין כרגע',
  duplicate: 'ההודעה כבר נשלחה בדקות האחרונות',
  invalid_recipient: 'כתובת הדוא"ל של המוזמן אינה תקינה',
  rate_limited: 'נשלחו יותר מדי הודעות. נסו שוב מאוחר יותר',
  not_active: 'ההזמנה אינה פעילה (בוטלה או שפג תוקפה)',
  not_authorized: 'אין הרשאה לשלוח הודעה עבור נכס זה',
};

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
  if (isDemoMode()) return { sent: false, error: 'מצב דמו — לא נשלח מייל אמיתי. העתיקו את הקישור או השתמשו ב-WhatsApp.' };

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
      token: input.signingUrl?.split('/sign/').pop()?.split(/[?#]/)[0],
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

export type GenerateAgreementPdfResult = { url: string | null; error?: string };

export async function generateAgreementPdf(
  signingLinkId: string,
  opts?: { preview?: boolean; forceRegenerate?: boolean; token?: string },
): Promise<GenerateAgreementPdfResult> {
  if (isDemoMode()) return { url: null, error: 'מצב דמו' };
  try {
    const data = await invokeEdgeFunction<{ success?: boolean; pdfUrl?: string; error?: string }>(
      'generate-agreement-pdf',
      {
        signingLinkId,
        token: opts?.token,
        mode: opts?.preview ? 'preview' : 'signed',
        forceRegenerate: opts?.forceRegenerate,
      },
    );
    if (data.error && !data.pdfUrl) {
      return { url: null, error: data.error };
    }
    return { url: data.pdfUrl ?? null };
  } catch (err) {
    const message = err instanceof ServiceError ? err.message : (err as Error).message;
    console.warn('generate-agreement-pdf failed:', message);
    return { url: null, error: message || 'הפקת המסמך נכשלה' };
  }
}

export async function sendSignedCopyEmail(input: {
  signingLinkId: string;
  recipients?: 'broker' | 'client' | 'both';
}): Promise<{ ok: boolean; error?: string }> {
  if (isDemoMode()) {
    return { ok: false, error: 'מצב דמו — לא נשלח מייל אמיתי' };
  }
  try {
    await invokeEdgeFunction<{ success?: boolean }>('send-signed-copy', input);
    return { ok: true };
  } catch (err) {
    const message = err instanceof ServiceError ? err.message : (err as Error).message;
    return { ok: false, error: message || 'שליחת העתק חתום נכשלה' };
  }
}

// silence unused import if tree-shaken oddly
void throwIfError;