/**
 * Sprint C1 — Admin staff reply email sender.
 * verify_jwt=true; uses dedicated claim/idempotency namespace (nexestate-reply-*).
 * Does NOT touch notify-public-inquiry or Sprint A inquiry email slots.
 *
 * Kill switch: SUPPORT_REPLY_SEND_DISABLED=true → refuse sends without claiming.
 * Local mock: SUPPORT_REPLY_EMAIL_PROVIDER=mock → count/send without Resend.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

type Body = {
  replyId?: string;
  retry?: boolean;
};

type ClaimRow = {
  id: string;
  action_id: string;
  source: 'public' | 'registered';
  inquiry_id: string | null;
  ticket_id: string | null;
  author_id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  body_text: string;
  body_html: string | null;
  body_hash: string;
  locale: string;
  delivery_status: string;
  claimed: boolean;
  claim_token: string | null;
  idempotency_key: string | null;
  provider_message_id: string | null;
  delivery_uncertain: boolean;
  outcome: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBrandedHtml(input: {
  locale: string;
  recipientName: string;
  subject: string;
  bodyText: string;
}): string {
  const isHe = input.locale !== 'en';
  const dir = isHe ? 'rtl' : 'ltr';
  const align = isHe ? 'right' : 'left';
  const brand = 'NexEstate';
  const greeting = isHe
    ? `שלום ${escapeHtml(input.recipientName || '')},`
    : `Hello ${escapeHtml(input.recipientName || '')},`;
  const footer = isHe
    ? 'בברכה,<br/>צוות NexEstate'
    : 'Best regards,<br/>The NexEstate Team';
  const note = isHe
    ? 'הודעה זו נשלחה על ידי צוות התמיכה של NexEstate. מענה למייל זה אינו נקלט אוטומטית במערכת.'
    : 'This message was sent by the NexEstate support team. Replies to this email are not ingested automatically.';
  const portal = appBaseUrl();
  const bodyHtml = escapeHtml(input.bodyText).replace(/\n/g, '<br/>');

  return `<!DOCTYPE html>
<html lang="${isHe ? 'he' : 'en'}" dir="${dir}">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#0b1220;font-family:Arial,Helvetica,sans-serif;color:#e5e7eb;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1220;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#111827;border:1px solid #1f2937;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:20px 24px;border-bottom:1px solid #1f2937;text-align:${align};">
          <div style="font-size:20px;font-weight:700;color:#60a5fa;">${brand}</div>
          <div style="font-size:12px;color:#9ca3af;margin-top:4px;">${isHe ? 'תשובת צוות תמיכה' : 'Support team reply'}</div>
        </td></tr>
        <tr><td style="padding:24px;text-align:${align};direction:${dir};">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">${greeting}</p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.7;white-space:pre-wrap;">${bodyHtml}</p>
          <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#d1d5db;">${footer}</p>
        </td></tr>
        <tr><td style="padding:16px 24px;border-top:1px solid #1f2937;text-align:${align};">
          <p style="margin:0;font-size:11px;line-height:1.5;color:#6b7280;">${note}</p>
          <p style="margin:8px 0 0;font-size:11px;"><a href="${escapeHtml(portal)}" style="color:#60a5fa;text-decoration:none;">${escapeHtml(portal)}</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

async function assertAdmin(authHeader: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const userClient = createUserClient(authHeader);
  const { data, error } = await userClient.rpc('is_admin');
  if (error) return { ok: false, status: 403, error: 'admin_check_failed' };
  if (data !== true) return { ok: false, status: 403, error: 'forbidden' };
  return { ok: true };
}

function providerMode(): 'resend' | 'mock' | 'disabled' {
  if ((Deno.env.get('SUPPORT_REPLY_SEND_DISABLED') || '').toLowerCase() === 'true') {
    return 'disabled';
  }
  const explicit = (Deno.env.get('SUPPORT_REPLY_EMAIL_PROVIDER') || '').toLowerCase();
  if (explicit === 'mock' || explicit === 'resend' || explicit === 'disabled') return explicit;
  const url = Deno.env.get('SUPABASE_URL') || '';
  if (/kong:8000|127\.0\.0\.1|localhost/.test(url)) return 'mock';
  return 'resend';
}

async function sendViaProvider(input: {
  to: string;
  subject: string;
  html: string;
  idempotencyKey: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const mode = providerMode();
  if (mode === 'disabled') return { ok: false, error: 'support_reply_send_disabled' };
  if (mode === 'mock') {
    // Deterministic mock id from idempotency key so retries do not invent a second message.
    const digest = Array.from(new TextEncoder().encode(input.idempotencyKey))
      .reduce((a, b) => (a + b) % 9973, 0);
    return { ok: true, id: `mock-reply-${digest}` };
  }
  return sendResendEmail({
    to: input.to,
    subject: input.subject,
    html: input.html,
    idempotencyKey: input.idempotencyKey,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  try {
    if (providerMode() === 'disabled') {
      return jsonResponse({ error: 'support_reply_send_disabled', outcome: 'disabled' }, 503);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    const admin = createAdminClient();
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user) {
      return jsonResponse({ error: 'invalid_session' }, 401);
    }

    const gate = await assertAdmin(authHeader);
    if (!gate.ok) return jsonResponse({ error: gate.error }, gate.status);

    const rawText = await req.text();
    if (rawText.length > 16_384) {
      return jsonResponse({ error: 'payload_too_large' }, 413);
    }
    const body = (rawText ? JSON.parse(rawText) : {}) as Body;
    const replyId = typeof body.replyId === 'string' ? body.replyId.trim() : '';
    const retry = body.retry === true;
    if (!replyId || !/^[0-9a-f-]{36}$/i.test(replyId)) {
      return jsonResponse({ error: 'missing_reply_id' }, 400);
    }

    // Recipient / subject / body are NEVER taken from the client — claim returns server-stored row.
    const { data: claimRows, error: claimError } = await admin.rpc('claim_support_outbound_reply', {
      p_reply_id: replyId,
      p_retry: retry,
      p_expected_body_hash: null,
    });

    if (claimError) {
      const msg = claimError.message || '';
      if (msg.includes('body_hash_mismatch')) {
        return jsonResponse({ error: 'body_hash_mismatch', outcome: 'rejected' }, 409);
      }
      if (msg.includes('not_allowed')) {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
      console.error('claim_support_outbound_reply', msg.slice(0, 200));
      return jsonResponse({ error: 'claim_failed' }, 500);
    }

    const claim = (Array.isArray(claimRows) ? claimRows[0] : claimRows) as ClaimRow | undefined;
    if (!claim) return jsonResponse({ error: 'not_found' }, 404);

    if (!claim.claimed || !claim.claim_token || !claim.idempotency_key) {
      const outcome = claim.outcome || 'not_eligible';
      return jsonResponse({
        success: true,
        outcome,
        deliveryStatus: claim.delivery_status,
        providerMessageId: claim.provider_message_id,
        deliveryUncertain: claim.delivery_uncertain,
        attemptedSend: false,
      });
    }

    if (!claim.recipient_email || claim.subject.length > 300 || claim.body_text.length > 20000) {
      await admin.rpc('finalize_support_outbound_reply', {
        p_reply_id: replyId,
        p_claim_token: claim.claim_token,
        p_status: 'failed',
        p_provider_message_id: null,
        p_body_html: null,
        p_error_code: 'invalid_stored_payload',
      });
      return jsonResponse({ error: 'invalid_stored_payload', outcome: 'failed' }, 400);
    }

    const html = renderBrandedHtml({
      locale: claim.locale,
      recipientName: claim.recipient_name || (claim.locale === 'en' ? 'there' : 'פונה יקר'),
      subject: claim.subject,
      bodyText: claim.body_text,
    });

    const send = await sendViaProvider({
      to: claim.recipient_email,
      subject: claim.subject,
      html,
      idempotencyKey: claim.idempotency_key,
    });

    if (!send.ok) {
      const uncertain =
        (send.error || '').toLowerCase().includes('timeout') ||
        (send.error || '').toLowerCase().includes('network');
      const status = uncertain ? 'delivery_uncertain' : 'failed';
      await admin.rpc('finalize_support_outbound_reply', {
        p_reply_id: replyId,
        p_claim_token: claim.claim_token,
        p_status: status,
        p_provider_message_id: null,
        p_body_html: html,
        p_error_code: send.error || 'resend_failed',
      });
      return jsonResponse({
        success: false,
        outcome: uncertain ? 'delivery_uncertain' : 'all_failed',
        deliveryStatus: status,
        attemptedSend: true,
        error: send.error || 'resend_failed',
      }, uncertain ? 200 : 502);
    }

    const { error: finError } = await admin.rpc('finalize_support_outbound_reply', {
      p_reply_id: replyId,
      p_claim_token: claim.claim_token,
      p_status: 'sent_to_provider',
      p_provider_message_id: send.id ?? null,
      p_body_html: html,
      p_error_code: null,
    });

    if (finError) {
      // Provider accepted but finalize failed — mark uncertain with provider id; never auto-resend.
      console.error('finalize_support_outbound_reply', (finError.message || '').slice(0, 200));
      await admin.rpc('finalize_support_outbound_reply', {
        p_reply_id: replyId,
        p_claim_token: claim.claim_token,
        p_status: 'delivery_uncertain',
        p_provider_message_id: send.id ?? null,
        p_body_html: html,
        p_error_code: 'finalize_failed_after_provider_accept',
      }).catch(() => null);
      return jsonResponse({
        success: true,
        outcome: 'delivery_uncertain',
        deliveryStatus: 'delivery_uncertain',
        providerMessageId: send.id ?? null,
        attemptedSend: true,
        warning: 'finalize_failed_after_provider_accept',
      });
    }

    return jsonResponse({
      success: true,
      outcome: 'sent_to_provider',
      deliveryStatus: 'sent_to_provider',
      providerMessageId: send.id ?? null,
      attemptedSend: true,
    });
  } catch (err) {
    console.error('admin-reply-inquiry', err instanceof Error ? err.message.slice(0, 200) : 'unknown');
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
