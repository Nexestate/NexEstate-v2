import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { generateAndStoreAgreementPdf, refreshSignedPdfDownloadUrl } from '../_shared/agreement-pdf.ts';
import {
  getSignedAgreementBrokerEmail,
  getSignedAgreementClientEmail,
} from '../_shared/email-templates.ts';
import {
  mapProviderToDeliveryStatus,
  mergeSignedCopyDelivery,
  readSignedCopyDelivery,
  type SignedCopyDeliveryMeta,
} from '../_shared/signed-copy-delivery.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

type Body = {
  signingLinkId: string;
  recipients?: 'broker' | 'client' | 'both';
};

async function actorMaySend(admin: ReturnType<typeof createAdminClient>, actorId: string, brokerId: string) {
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
    const body = (await req.json()) as Body;
    if (!body.signingLinkId?.trim()) {
      return jsonResponse({ success: false, error: 'חסר מזהה הסכם', code: 'INVALID' }, 400);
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
      .select('*')
      .eq('id', body.signingLinkId.trim())
      .maybeSingle();

    if (linkErr || !link) {
      return jsonResponse({ success: false, error: 'הסכם לא נמצא', code: 'NOT_FOUND' }, 404);
    }

    if (!(await actorMaySend(admin, user.id, String(link.broker_id)))) {
      return jsonResponse({ success: false, error: 'אין הרשאה', code: 'FORBIDDEN' }, 403);
    }

    if (link.status !== 'signed' && !link.signed_at) {
      return jsonResponse({ success: false, error: 'ההסכם טרם נחתם', code: 'NOT_SIGNED' }, 400);
    }

    const meta = readSignedCopyDelivery(link.hidden_details);
    const lastSend = Math.max(
      meta?.broker?.at ? new Date(meta.broker.at).getTime() : 0,
      meta?.client?.at ? new Date(meta.client.at).getTime() : 0,
    );
    if (lastSend && Date.now() - lastSend < 60_000) {
      return jsonResponse(
        {
          success: false,
          error: 'נשלח לאחרונה. המתינו דקה לפני שליחה חוזרת.',
          code: 'RATE_LIMIT',
        },
        429,
      );
    }

    let pdfUrl = link.pdf_url as string | null;
    if (!pdfUrl) {
      pdfUrl = await generateAndStoreAgreementPdf(admin, link as Record<string, unknown>, {
        mode: 'signed',
      });
    }
    if (pdfUrl) {
      pdfUrl = await refreshSignedPdfDownloadUrl(admin, { ...link, pdf_url: pdfUrl }) ?? pdfUrl;
    }
    if (!pdfUrl) {
      return jsonResponse({
        success: false,
        error: 'מסמך חתום אינו זמין עדיין — נסו שוב בעוד כמה דקות',
        code: 'PDF_NOT_READY',
      },
        503,
      );
    }

    const recipients = body.recipients ?? 'both';
    const agreementLink = `${appBaseUrl()}/sign/${link.token}`;
    const propertyDescription = String(
      link.property_description || link.exact_address || link.property_address || 'נכס',
    );
    const signedAtDisplay = link.signed_at
      ? new Date(String(link.signed_at)).toLocaleString('he-IL')
      : new Date().toLocaleString('he-IL');

    let brokerEmail: string | null = null;
    let brokerName = String(link.broker_name || 'מתווך');
    if (link.broker_id) {
      const { data: broker } = await admin
        .from('profiles')
        .select('email, full_name')
        .eq('id', link.broker_id as string)
        .maybeSingle();
      brokerEmail = broker?.email?.trim() || null;
      brokerName = broker?.full_name || brokerName;
    }

    const clientEmail = (link.client_email as string | null)?.trim() || null;
    const patch: SignedCopyDeliveryMeta = {};

    if ((recipients === 'broker' || recipients === 'both') && brokerEmail) {
      const send = await sendResendEmail({
        to: brokerEmail,
        subject: `עותק הסכם חתום — ${link.client_name}`,
        html: getSignedAgreementBrokerEmail({
          brokerName,
          clientName: String(link.client_name),
          clientPhone: String(link.client_phone || '—'),
          clientEmail: clientEmail ?? undefined,
          propertyDescription,
          dealType: String(link.deal_type || 'sale'),
          signedAt: signedAtDisplay,
          agreementLink,
          pdfDownloadLink: pdfUrl,
        }),
      });
      patch.broker = { ...mapProviderToDeliveryStatus(send), email: brokerEmail };
    } else if (recipients === 'broker' || recipients === 'both') {
      patch.broker = { status: 'no_email', at: new Date().toISOString() };
    }

    if ((recipients === 'client' || recipients === 'both') && clientEmail) {
      const send = await sendResendEmail({
        to: clientEmail,
        subject: 'עותק הסכם חתום — NexEstate',
        html: getSignedAgreementClientEmail({
          clientName: String(link.client_name),
          brokerName,
          propertyDescription,
          dealType: String(link.deal_type || 'sale'),
          signedAt: signedAtDisplay,
          agreementLink,
          pdfDownloadLink: pdfUrl,
        }),
      });
      patch.client = { ...mapProviderToDeliveryStatus(send), email: clientEmail };
    } else if (recipients === 'client' || recipients === 'both') {
      patch.client = { status: 'no_email', at: new Date().toISOString() };
    }

    const hidden_details = mergeSignedCopyDelivery(link.hidden_details, patch);
    await admin.from('signing_links').update({ hidden_details, pdf_url: pdfUrl }).eq('id', link.id);

    return jsonResponse({
      success: true,
      signed_copy_delivery: readSignedCopyDelivery(hidden_details),
      pdfUrl,
    });
  } catch (err) {
    console.error('send-signed-copy', err);
    return jsonResponse({ success: false, error: 'שגיאת שרת', code: 'INTERNAL' }, 500);
  }
});