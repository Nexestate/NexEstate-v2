import { mayManageSigningLink } from '../_shared/signing-access.ts';
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import {
  extractSigningTokenFromUrl,
  isSameAppOrigin,
} from '../_shared/app-origin.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

interface SendSigningLinkBody {
  signingLinkId?: string;
  signing_link_id?: string;
  signingUrl?: string;
  token?: string;
}

const LINK_SELECT =
  'id, broker_id, client_name, client_email, recipient_email, token, status, broker_name, document_title, sent_at, expires_at';

function recipientEmail(row: Record<string, unknown>): string | null {
  const raw =
    (row.client_email as string | null) ??
    (row.recipient_email as string | null) ??
    '';
  const trimmed = raw.trim();
  return trimmed || null;
}

function mapProviderError(error?: string): string {
  if (!error) return 'שליחת המייל נכשלה. נסו להעתיק את הקישור או לשלוח ב-WhatsApp.';
  if (error.includes('RESEND_API_KEY')) {
    return 'שירות האימייל אינו מוגדר בשרת. השתמשו בהעתקת קישור או ב-WhatsApp עד להשלמת ההגדרה.';
  }
  if (/domain|verify|not verified/i.test(error)) {
    return 'דומיין השולח אינו מאומת ב-Resend. העתיקו את הקישור או פנו למנהל המערכת לאימות דומיין.';
  }
  return 'שליחת המייל נכשלה. נסו להעתיק את הקישור או לשלוח ב-WhatsApp.';
}

async function resolveSigningLink(
  admin: ReturnType<typeof createAdminClient>,
  body: SendSigningLinkBody,
): Promise<{ row: Record<string, unknown> | null; staleId: boolean }> {
  const requestedId = (body.signingLinkId || body.signing_link_id)?.trim();
  const tokenFromUrl = extractSigningTokenFromUrl(body.signingUrl);
  const token = body.token?.trim() || tokenFromUrl;

  let row: Record<string, unknown> | null = null;

  if (requestedId) {
    const { data, error } = await admin
      .from('signing_links')
      .select(LINK_SELECT)
      .eq('id', requestedId)
      .maybeSingle();
    if (!error && data) row = data as Record<string, unknown>;
  }

  if (!row && token) {
    const { data, error } = await admin
      .from('signing_links')
      .select(LINK_SELECT)
      .eq('token', token)
      .maybeSingle();
    if (!error && data) row = data as Record<string, unknown>;
  }

  if (!row) return { row: null, staleId: false };

  const staleId = Boolean(
    requestedId && String(row.id) !== requestedId && token && String(row.token) === token,
  );

  if (requestedId && String(row.id) !== requestedId && (!token || String(row.token) !== token)) {
    return { row: null, staleId: true };
  }

  return { row, staleId };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ success: false, error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
  }

  try {
    const body = (await req.json()) as SendSigningLinkBody;
  const signingLinkId = (body.signingLinkId || body.signing_link_id)?.trim();
    const tokenHint = body.token?.trim() || extractSigningTokenFromUrl(body.signingUrl);

    if (!signingLinkId && !tokenHint) {
      return jsonResponse(
        { success: false, error: 'חסר מזהה או טוקן לקישור חתימה', code: 'INVALID' },
        400,
      );
    }

    const userClient = createUserClient(authHeader);
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user || user.is_anonymous) {
      return jsonResponse({ success: false, error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
    }

    const admin = createAdminClient();
    const { row: link, staleId } = await resolveSigningLink(admin, body);

    if (!link) {
      const message = staleId
        ? 'ההסכם עודכן — סגרו ופתחו שוב את ניהול ההסכם ואז שלחו מחדש'
        : 'קישור החתימה לא נמצא';
      return jsonResponse({ success: false, error: message, code: 'NOT_FOUND' }, 404);
    }

    if (!(await mayManageSigningLink(userClient, user.id, String(link.broker_id)))) {
      return jsonResponse({ success: false, error: 'אין הרשאה לשלוח קישור זה', code: 'FORBIDDEN' }, 403);
    }

    if (link.status === 'signed') {
      return jsonResponse(
        { success: false, error: 'ההסכם כבר נחתם — לא ניתן לשלוח קישור חדש', code: 'SIGNED' },
        409,
      );
    }

    if (typeof link.status !== 'string' || !['pending', 'sent', 'opened'].includes(link.status)) {
      return jsonResponse(
        { success: false, error: 'קישור החתימה אינו פעיל', code: 'INACTIVE' },
        409,
      );
    }

    const expiresAt = link.expires_at ? new Date(String(link.expires_at)).getTime() : 0;
    if (expiresAt && expiresAt < Date.now()) {
      return jsonResponse(
        { success: false, error: 'קישור החתימה פג תוקף', code: 'EXPIRED' },
        410,
      );
    }

    const sentAt = link.sent_at ? new Date(String(link.sent_at)).getTime() : 0;
    const minGapMs = 60_000;
    if (sentAt && Date.now() - sentAt < minGapMs) {
      return jsonResponse(
        {
          success: false,
          error: 'נשלח מייל לאחרונה. המתינו דקה לפני שליחה חוזרת, או השתמשו ב-WhatsApp / העתקת קישור.',
          code: 'RATE_LIMIT',
        },
        429,
      );
    }

    const email = recipientEmail(link);
    if (!email) {
      return jsonResponse({ success: false, error: 'חסר אימייל ללקוח בקישור', code: 'NO_EMAIL' }, 400);
    }

    const base = appBaseUrl();
    const signingUrl = body.signingUrl?.trim() || `${base}/sign/${link.token}`;
    if (body.signingUrl?.trim()) {
      if (!isSameAppOrigin(signingUrl, base)) {
        return jsonResponse(
          { success: false, error: 'קישור חתימה חייב להיות מדומיין האפליקציה', code: 'INVALID_URL' },
          400,
        );
      }
      try {
        const pathname = new URL(signingUrl).pathname;
        if (!pathname.startsWith('/sign/')) {
          return jsonResponse(
            { success: false, error: 'קישור חתימה חייב להצביע על דף חתימה', code: 'INVALID_URL' },
            400,
          );
        }
      } catch {
        return jsonResponse({ success: false, error: 'קישור חתימה לא תקין', code: 'INVALID_URL' }, 400);
      }
      const urlToken = extractSigningTokenFromUrl(signingUrl);
      if (urlToken && urlToken !== String(link.token)) {
        return jsonResponse(
          {
            success: false,
            error: 'קישור החתימה לא תואם לרשומה הנוכחית — העתיקו את הקישור המעודכן מהמסך',
            code: 'TOKEN_MISMATCH',
          },
          409,
        );
      }
    }

    const broker = (link.broker_name as string | null)?.trim() || 'הסוכן שלכם';
    const clientName = String(link.client_name || 'לקוח/ה');
    const docTitle = (link.document_title as string | null)?.trim();

    const html = `
      <div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;">
        <p>שלום ${clientName},</p>
        <p>${broker} שלח/ה לכם קישור לחתימה דיגיטלית${docTitle ? ` על «${docTitle}»` : ' על הסכם תיווך'} ב-NexEstate.</p>
        <p><a href="${signingUrl}" style="display:inline-block;padding:12px 20px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:8px;">פתיחת קישור לחתימה</a></p>
        <p style="font-size:13px;color:#64748b;">אם הכפתור לא עובד, העתיקו את הקישור:<br/><span style="word-break:break-all;">${signingUrl}</span></p>
      </div>
    `.trim();

    const result = await sendResendEmail({
      to: email,
      subject: 'קישור לחתימה על הסכם — NexEstate',
      html,
    });

    if (!result.ok) {
      console.error('send-signing-link Resend:', result.error);
      const { data: actorProfile } = await admin
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      const role = actorProfile?.role as string | undefined;
      const isAdmin = role === 'admin' || role === 'superadmin';
      return jsonResponse(
        {
          success: false,
          error: mapProviderError(result.error),
          code: 'EMAIL_PROVIDER',
          ...(isAdmin ? { providerDetail: result.error } : {}),
        },
        502,
      );
    }

    const { data: saved, error: saveError } = await admin
      .from('signing_links')
      .update({
        sent_at: new Date().toISOString(),
        status: link.status === 'pending' ? 'sent' : link.status,
      })
      .eq('id', link.id)
      .eq('status', link.status)
      .is('signed_at', null)
      .select('id')
      .maybeSingle();
    if (saveError || !saved) {
      return jsonResponse({
        success: false,
        code: 'DELIVERY_STATE_UNCONFIRMED',
        error: 'המייל נמסר לספק אך מצב ההסכם לא עודכן. בדקו לפני שליחה חוזרת.',
      });
    }

    return jsonResponse({ success: true, emailId: result.id, signingLinkId: link.id });
  } catch (err) {
    console.error('send-signing-link', err);
    return jsonResponse({ success: false, error: 'שגיאת שרת בשליחת המייל', code: 'INTERNAL' }, 500);
  }
});
