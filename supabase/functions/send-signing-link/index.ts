import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

interface SendSigningLinkBody {
  signingLinkId: string;
  signingUrl?: string;
}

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

async function actorMaySendLink(admin: ReturnType<typeof createAdminClient>, actorId: string, brokerId: string) {
  if (actorId === brokerId) return true;
  const { data: profile } = await admin.from('profiles').select('role').eq('id', actorId).maybeSingle();
  const role = profile?.role as string | undefined;
  return role === 'admin' || role === 'superadmin';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ success: false, error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
  }

  try {
    const body = (await req.json()) as SendSigningLinkBody;
    if (!body.signingLinkId) {
      return jsonResponse({ success: false, error: 'חסר מזהה קישור חתימה', code: 'INVALID' }, 400);
    }

    const userClient = createUserClient(authHeader);
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user) {
      return jsonResponse({ success: false, error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
    }

    const admin = createAdminClient();
    const { data: link, error: linkErr } = await admin
      .from('signing_links')
      .select(
        'id, broker_id, client_name, client_email, recipient_email, token, status, broker_name, document_title, sent_at',
      )
      .eq('id', body.signingLinkId)
      .maybeSingle();

    if (linkErr || !link) {
      return jsonResponse({ success: false, error: 'קישור החתימה לא נמצא', code: 'NOT_FOUND' }, 404);
    }

    if (!(await actorMaySendLink(admin, user.id, String(link.broker_id)))) {
      return jsonResponse({ success: false, error: 'אין הרשאה לשלוח קישור זה', code: 'FORBIDDEN' }, 403);
    }

    if (link.status === 'signed') {
      return jsonResponse({ success: false, error: 'ההסכם כבר נחתם — לא ניתן לשלוח קישור חדש', code: 'SIGNED' }, 409);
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

    const email = recipientEmail(link as Record<string, unknown>);
    if (!email) {
      return jsonResponse({ success: false, error: 'חסר אימייל ללקוח בקישור', code: 'NO_EMAIL' }, 400);
    }

    const base = appBaseUrl();
    const signingUrl = body.signingUrl?.trim() || `${base}/sign/${link.token}`;
    if (body.signingUrl?.trim()) {
      try {
        const u = new URL(signingUrl);
        const allowed = new URL(base);
        if (u.origin !== allowed.origin || !u.pathname.startsWith('/sign/')) {
          return jsonResponse(
            { success: false, error: 'קישור חתימה חייב להיות מדומיין האפליקציה', code: 'INVALID_URL' },
            400,
          );
        }
      } catch {
        return jsonResponse(
          { success: false, error: 'קישור חתימה לא תקין', code: 'INVALID_URL' },
          400,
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

    await admin
      .from('signing_links')
      .update({
        sent_at: new Date().toISOString(),
        status: link.status === 'pending' ? 'sent' : link.status,
      })
      .eq('id', body.signingLinkId);

    return jsonResponse({ success: true, emailId: result.id });
  } catch (err) {
    console.error('send-signing-link', err);
    return jsonResponse({ success: false, error: 'שגיאת שרת בשליחת המייל', code: 'INTERNAL' }, 500);
  }
});