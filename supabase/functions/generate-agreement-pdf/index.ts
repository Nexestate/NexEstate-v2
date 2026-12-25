import { mayManageSigningLink } from '../_shared/signing-access.ts';
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { generateAndStoreAgreementPdf } from '../_shared/agreement-pdf.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

interface PdfBody {
  signingLinkId?: string;
  token?: string;
  /** preview = watermark, לא מעדכן pdf_url של חתום */
  mode?: 'preview' | 'signed';
  forceRegenerate?: boolean;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
  }

  try {
    const userClient = createUserClient(authHeader);
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user || user.is_anonymous) {
      return jsonResponse({ error: 'נדרשת התחברות', code: 'UNAUTHORIZED' }, 401);
    }

    const body: PdfBody = await req.json();
    if (!body.signingLinkId && !body.token) {
      return jsonResponse({ error: 'signingLinkId or token required' }, 400);
    }

    let mode: 'preview' | 'signed' = body.mode === 'preview' ? 'preview' : 'signed';

    const supabase = createAdminClient();
    let query = supabase.from('signing_links').select('*');
    if (body.signingLinkId) query = query.eq('id', body.signingLinkId);
    else query = query.eq('token', body.token!);

    const { data: link, error } = await query.maybeSingle();
    if (error || !link) {
      return jsonResponse({ error: 'Signing link not found' }, 404);
    }

    if (!(await mayManageSigningLink(userClient, user.id, String(link.broker_id)))) {
      return jsonResponse({ error: 'אין הרשאה להפיק מסמך זה', code: 'FORBIDDEN' }, 403);
    }

    const isSigned = link.status === 'signed' && Boolean(link.signed_at);
    if (isSigned) mode = 'signed';
    else if (mode === 'signed' || !['pending', 'sent'].includes(link.status) || link.signed_at) {
      return jsonResponse({ error: 'ההסכם אינו זמין להפקה', code: 'NOT_SIGNED' }, 400);
    }

    const pdfUrl = await generateAndStoreAgreementPdf(supabase, link as Record<string, unknown>, {
      mode,
      forceRegenerate: Boolean(body.forceRegenerate),
    });

    if (!pdfUrl) {
      return jsonResponse({ error: 'הפקת המסמך נכשלה', code: 'PDF_FAILED' }, 500);
    }

    return jsonResponse({ success: true, pdfUrl, mode });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});
