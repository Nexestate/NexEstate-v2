/**
 * Sprint C1 — Admin staff reply email sender.
 * verify_jwt=true; dedicated claim/idempotency namespace (nexestate-reply-*).
 * Does NOT touch notify-public-inquiry or Sprint A inquiry email slots.
 *
 * Kill switch (either):
 *   SUPPORT_REPLY_SEND_DISABLED=true (env)
 *   support_runtime_flags.support_reply_send_disabled = 'true' (DB, service_role)
 *
 * UAT recipient allowlist (server-only, fail-closed — cannot be set from the client):
 *   SUPPORT_REPLY_UAT_ALLOWLIST (env) OR support_runtime_flags.support_reply_uat_recipient_allowlist
 *   Optional budget: support_reply_uat_max_sends (default 1 successful provider accept)
 *   When kill switch is open, sends still require a non-empty allowlist + exact recipient match.
 *
 * Mock provider is LOCAL ONLY (kong/127.0.0.1/localhost). Never on production hosts.
 * Every provider attempt is recorded in support_reply_provider_attempts for measurement.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';
import { interpretSupportReplySendDisabled } from '../_shared/supportReplyKillSwitch.ts';
import { decideUatRecipientSend } from '../_shared/supportReplyUatAllowlist.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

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

function isLocalSupabaseUrl(url: string): boolean {
  return /kong:8000|127\.0\.0\.1|localhost/.test(url);
}

function isProductionSupabaseUrl(url: string): boolean {
  return /ynpdtbgmbunntckqmcaf|supabase\.co/i.test(url);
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

async function isSendDisabled(admin: SupabaseClient): Promise<boolean> {
  const envValue = Deno.env.get('SUPPORT_REPLY_SEND_DISABLED');
  try {
    const { data, error } = await admin
      .from('support_runtime_flags')
      .select('value')
      .eq('key', 'support_reply_send_disabled')
      .maybeSingle();
    return interpretSupportReplySendDisabled({
      envValue,
      dbValue: data?.value ?? null,
      dbError: Boolean(error),
      dbRowMissing: !error && !data,
    });
  } catch {
    // Fail-closed on unexpected DB/client failures.
    return interpretSupportReplySendDisabled({
      envValue,
      dbError: true,
    });
  }
}

async function loadRuntimeFlag(
  admin: SupabaseClient,
  key: string,
): Promise<{ value: string | null; missing: boolean; error: boolean }> {
  try {
    const { data, error } = await admin
      .from('support_runtime_flags')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) return { value: null, missing: false, error: true };
    if (!data) return { value: null, missing: true, error: false };
    return { value: data.value ?? null, missing: false, error: false };
  } catch {
    return { value: null, missing: false, error: true };
  }
}

/** Server-only allowlist source: env wins when set; otherwise DB flag. Never accept client input. */
async function resolveUatAllowlistConfig(admin: SupabaseClient): Promise<{
  allowlistRaw: string | null;
  allowlistMissing: boolean;
  allowlistError: boolean;
  maxSendsRaw: string | null;
  successfulSendCount: number;
}> {
  const envAllow = (Deno.env.get('SUPPORT_REPLY_UAT_ALLOWLIST') || '').trim();
  if (envAllow) {
    const maxFlag = await loadRuntimeFlag(admin, 'support_reply_uat_max_sends');
    const { count, error: countError } = await admin
      .from('support_reply_provider_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('outcome', 'accepted')
      .in('provider', ['resend', 'mock']);
    return {
      allowlistRaw: envAllow,
      allowlistMissing: false,
      allowlistError: Boolean(countError) || maxFlag.error,
      maxSendsRaw: maxFlag.missing ? null : maxFlag.value,
      successfulSendCount: countError ? Number.MAX_SAFE_INTEGER : count ?? 0,
    };
  }

  const allowFlag = await loadRuntimeFlag(admin, 'support_reply_uat_recipient_allowlist');
  const maxFlag = await loadRuntimeFlag(admin, 'support_reply_uat_max_sends');
  const { count, error: countError } = await admin
    .from('support_reply_provider_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('outcome', 'accepted')
    .in('provider', ['resend', 'mock']);

  return {
    allowlistRaw: allowFlag.value,
    allowlistMissing: allowFlag.missing,
    allowlistError: allowFlag.error || maxFlag.error || Boolean(countError),
    maxSendsRaw: maxFlag.missing ? null : maxFlag.value,
    // Fail-closed on count errors by exhausting budget.
    successfulSendCount: countError ? Number.MAX_SAFE_INTEGER : count ?? 0,
  };
}

function resolveProviderMode(url: string): 'resend' | 'mock' | 'disabled' {
  if ((Deno.env.get('SUPPORT_REPLY_SEND_DISABLED') || '').toLowerCase() === 'true') {
    return 'disabled';
  }
  const explicit = (Deno.env.get('SUPPORT_REPLY_EMAIL_PROVIDER') || '').toLowerCase();
  // Production hosts: never mock — refuse fake success even if misconfigured.
  if (isProductionSupabaseUrl(url)) {
    if (explicit === 'mock') return 'disabled';
    if (explicit === 'disabled') return 'disabled';
    return 'resend';
  }
  if (explicit === 'disabled') return 'disabled';
  if (explicit === 'resend') return 'resend';
  if (explicit === 'mock') {
    return isLocalSupabaseUrl(url) ? 'mock' : 'disabled';
  }
  // Default: mock only on local Kong/loopback; otherwise Resend.
  if (isLocalSupabaseUrl(url)) return 'mock';
  return 'resend';
}

async function recordAttempt(
  admin: SupabaseClient,
  input: {
    replyId: string;
    idempotencyKey: string;
    provider: string;
    outcome: string;
    providerMessageId?: string | null;
    errorCode?: string | null;
  },
): Promise<void> {
  await admin.from('support_reply_provider_attempts').insert({
    reply_id: input.replyId,
    idempotency_key: input.idempotencyKey,
    provider: input.provider,
    outcome: input.outcome,
    provider_message_id: input.providerMessageId ?? null,
    error_code: input.errorCode ?? null,
  });
}

async function sendViaProvider(
  admin: SupabaseClient,
  input: {
    replyId: string;
    to: string;
    subject: string;
    html: string;
    idempotencyKey: string;
  },
): Promise<{ ok: boolean; id?: string; error?: string; provider: string; crashBeforeFinalize?: boolean }> {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const mode = resolveProviderMode(url);
  if (mode === 'disabled') {
    await recordAttempt(admin, {
      replyId: input.replyId,
      idempotencyKey: input.idempotencyKey,
      provider: 'disabled',
      outcome: 'blocked',
      errorCode: 'support_reply_send_disabled',
    });
    return { ok: false, error: 'support_reply_send_disabled', provider: 'disabled' };
  }

  if (mode === 'mock') {
    const localTag = input.to.toLowerCase();
    // Synthetic local-only recipient behaviors (never real customer domains).
    if (localTag.includes('fail-before@') || localTag.startsWith('fail-before+')) {
      await recordAttempt(admin, {
        replyId: input.replyId,
        idempotencyKey: input.idempotencyKey,
        provider: 'mock',
        outcome: 'failed_before_send',
        errorCode: 'mock_fail_before',
      });
      return { ok: false, error: 'mock_fail_before', provider: 'mock' };
    }
    if (localTag.includes('timeout@') || localTag.startsWith('timeout+')) {
      await recordAttempt(admin, {
        replyId: input.replyId,
        idempotencyKey: input.idempotencyKey,
        provider: 'mock',
        outcome: 'timeout',
        errorCode: 'timeout',
      });
      return { ok: false, error: 'timeout', provider: 'mock' };
    }

    const digest = Array.from(new TextEncoder().encode(input.idempotencyKey)).reduce(
      (a, b) => (a + b) % 9973,
      0,
    );
    const id = `mock-reply-${digest}`;
    await recordAttempt(admin, {
      replyId: input.replyId,
      idempotencyKey: input.idempotencyKey,
      provider: 'mock',
      outcome: 'accepted',
      providerMessageId: id,
    });
    const crashBeforeFinalize =
      localTag.includes('crash-finalize@') || localTag.startsWith('crash-finalize+');
    return { ok: true, id, provider: 'mock', crashBeforeFinalize };
  }

  const send = await sendResendEmail({
    to: input.to,
    subject: input.subject,
    html: input.html,
    idempotencyKey: input.idempotencyKey,
  });
  await recordAttempt(admin, {
    replyId: input.replyId,
    idempotencyKey: input.idempotencyKey,
    provider: 'resend',
    outcome: send.ok ? 'accepted' : 'failed',
    providerMessageId: send.id ?? null,
    errorCode: send.ok ? null : send.error || 'resend_failed',
  });
  return { ...send, provider: 'resend' };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    const admin = createAdminClient();
    if (await isSendDisabled(admin)) {
      return jsonResponse({ error: 'support_reply_send_disabled', outcome: 'disabled' }, 503);
    }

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

    // UAT allowlist — server-only. Opening the kill switch without allowlist still blocks all sends.
    const uatCfg = await resolveUatAllowlistConfig(admin);
    const uatGate = decideUatRecipientSend({
      recipientEmail: claim.recipient_email,
      allowlistRaw: uatCfg.allowlistRaw,
      allowlistMissing: uatCfg.allowlistMissing,
      allowlistError: uatCfg.allowlistError,
      maxSendsRaw: uatCfg.maxSendsRaw,
      successfulSendCount: uatCfg.successfulSendCount,
    });
    if (!uatGate.allowed) {
      await recordAttempt(admin, {
        replyId,
        idempotencyKey: claim.idempotency_key,
        provider: 'uat_allowlist',
        outcome: 'blocked',
        errorCode: uatGate.reason,
      });
      await admin.rpc('finalize_support_outbound_reply', {
        p_reply_id: replyId,
        p_claim_token: claim.claim_token,
        p_status: 'failed',
        p_provider_message_id: null,
        p_body_html: null,
        p_error_code: `uat_${uatGate.reason}`,
      });
      return jsonResponse(
        {
          error: 'uat_recipient_not_allowed',
          outcome: 'blocked',
          reason: uatGate.reason,
          attemptedSend: false,
        },
        403,
      );
    }

    const html = renderBrandedHtml({
      locale: claim.locale,
      recipientName: claim.recipient_name || (claim.locale === 'en' ? 'there' : 'פונה יקר'),
      subject: claim.subject,
      bodyText: claim.body_text,
    });

    const send = await sendViaProvider(admin, {
      replyId,
      to: claim.recipient_email,
      subject: claim.subject,
      html,
      idempotencyKey: claim.idempotency_key,
    });

    if (send.ok && send.crashBeforeFinalize) {
      // Simulate process crash after provider accept — leave row in sending with provider id unset
      // until a later reclaim marks uncertain (provider id present path) or operator inspects attempts log.
      await admin
        .from('support_outbound_replies')
        .update({
          provider_message_id: send.id ?? null,
          delivery_status: 'sending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', replyId)
        .eq('claim_token', claim.claim_token);
      return jsonResponse({
        success: true,
        outcome: 'delivery_uncertain',
        deliveryStatus: 'sending',
        providerMessageId: send.id ?? null,
        attemptedSend: true,
        warning: 'simulated_crash_after_provider_accept',
      });
    }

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
      return jsonResponse(
        {
          success: false,
          outcome: uncertain ? 'delivery_uncertain' : 'all_failed',
          deliveryStatus: status,
          attemptedSend: true,
          error: send.error || 'resend_failed',
        },
        uncertain ? 200 : 502,
      );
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
      console.error('finalize_support_outbound_reply', (finError.message || '').slice(0, 200));
      await admin
        .rpc('finalize_support_outbound_reply', {
          p_reply_id: replyId,
          p_claim_token: claim.claim_token,
          p_status: 'delivery_uncertain',
          p_provider_message_id: send.id ?? null,
          p_body_html: html,
          p_error_code: 'finalize_failed_after_provider_accept',
        })
        .catch(() => null);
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
