/**
 * Notify visitor + configured admin after a public site inquiry is stored.
 * Recipients and templates are server-controlled — clients may only pass inquiryId (+ optional retry).
 * Anonymous callers never receive inquiry PII in the response.
 * Claims are atomic/idempotent per channel with claim_token ownership + Resend Idempotency-Key.
 * Inquiry rows are never deleted on email failure.
 * Existing production rows (NULL status / older than max age) are not emailed on deploy.
 *
 * ACL: public_site_inquiries is RPC-only (table REVOKE + RLS). Never use PostgREST .from() on it —
 * service_role API keys still get permission denied, which previously false-404'd before claim/send.
 * Schema: 20261229160000 / 61000 / 61100 (retry allows NULL claim).
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

type DeliveryStatus =
  | 'pending'
  | 'sending'
  | 'sent_to_provider'
  | 'failed'
  | 'skipped_no_provider'
  | 'skipped_no_recipient'
  | 'duplicate_suppressed';

/** Explicit retry outcomes — never imply success when nothing was sent. */
type RetryOutcome =
  | 'both_channels_sent'
  | 'partial_sent'
  | 'all_failed'
  | 'no_eligible_channels'
  | 'already_complete'
  | 'in_progress'
  | 'recovered_prior_provider'
  | 'delivery_uncertain';

type ClaimRow = {
  id: string;
  inquiry_type: string;
  full_name: string;
  email: string;
  subject: string;
  message: string | null;
  source_path: string;
  created_at: string;
  visitor_email_status: string | null;
  admin_email_status: string | null;
  email_delivery: Record<string, unknown> | null;
  claimed: boolean;
  claim_token: string | null;
  idempotency_key: string | null;
};

const INITIAL_MAX_AGE_MINUTES = 15;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function adminRecipient(): string | null {
  const raw = (Deno.env.get('PUBLIC_INQUIRY_NOTIFY_EMAIL') || '').trim();
  if (!raw || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw)) return null;
  return raw.toLowerCase();
}

function mapSend(result: { ok: boolean; id?: string; error?: string }): {
  status: DeliveryStatus;
  provider_id?: string;
  error?: string;
} {
  if (result.ok) {
    return { status: 'sent_to_provider', provider_id: result.id };
  }
  if (result.error?.includes('RESEND_API_KEY')) {
    return { status: 'skipped_no_provider', error: 'provider_not_configured' };
  }
  return { status: 'failed', error: (result.error || 'send_failed').slice(0, 200) };
}

function configFlags() {
  return {
    fromConfigured: Boolean(Deno.env.get('RESEND_API_KEY')),
    adminRecipientConfigured: Boolean(adminRecipient()),
  };
}

function looksLikeJwt(token: string): boolean {
  return token.split('.').length === 3;
}

function isAccepted(status: string | null | undefined): boolean {
  return status === 'sent_to_provider' || status === 'duplicate_suppressed';
}

function isFailedLike(status: string | null | undefined): boolean {
  return (
    status === 'failed' ||
    status === 'skipped_no_provider' ||
    status === 'skipped_no_recipient'
  );
}

/** Admin retry gate — profile role via caller JWT + RLS (not service_role table ACL). */
async function requireAdminActor(req: Request, admin: ReturnType<typeof createAdminClient>): Promise<boolean> {
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token || !looksLikeJwt(token)) return false;

  let userId: string | null = null;
  const { data: userData, error } = await admin.auth.getUser(token);
  if (!error && userData.user) {
    userId = userData.user.id;
  } else {
    try {
      const userClient = createUserClient(authHeader);
      const { data, error: uErr } = await userClient.auth.getUser();
      if (uErr || !data.user) return false;
      userId = data.user.id;
    } catch {
      return false;
    }
  }
  if (!userId) return false;

  try {
    const userClient = createUserClient(authHeader);
    const { data: profile } = await userClient.from('profiles').select('role').eq('id', userId).maybeSingle();
    return profile?.role === 'admin' || profile?.role === 'superadmin';
  } catch {
    return false;
  }
}

async function claimSlot(
  admin: ReturnType<typeof createAdminClient>,
  inquiryId: string,
  channel: 'visitor' | 'admin',
  retry: boolean,
  maxAge: number | null,
): Promise<ClaimRow | null> {
  const { data, error } = await admin.rpc('claim_public_inquiry_email_slot', {
    p_inquiry_id: inquiryId,
    p_channel: channel,
    p_retry: retry,
    p_max_age_minutes: maxAge,
  });
  if (error) {
    console.error('claim_public_inquiry_email_slot', channel, error.message);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return (row as ClaimRow) ?? null;
}

async function finalizeSlot(
  admin: ReturnType<typeof createAdminClient>,
  inquiryId: string,
  channel: 'visitor' | 'admin',
  claimToken: string,
  status: DeliveryStatus,
  patch: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await admin.rpc('finalize_public_inquiry_email_slot', {
    p_inquiry_id: inquiryId,
    p_channel: channel,
    p_claim_token: claimToken,
    p_status: status,
    p_delivery_patch: patch,
  });
  if (error) {
    console.error('finalize_public_inquiry_email_slot', channel, error.message);
    return false;
  }
  return data === true;
}

function priorProviderId(
  delivery: Record<string, unknown> | null | undefined,
  channel: 'visitor' | 'admin',
): string | null {
  const block = delivery?.[channel];
  if (!block || typeof block !== 'object') return null;
  const id = (block as { provider_id?: unknown }).provider_id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

function isDeliveryUncertain(
  delivery: Record<string, unknown> | null | undefined,
  channel: 'visitor' | 'admin',
): boolean {
  const flag = delivery?.[`${channel}_delivery_uncertain`];
  return flag === true || flag === 'true';
}

function classifyRetryOutcome(input: {
  visitorClaimed: boolean;
  adminClaimed: boolean;
  visitorStatus: DeliveryStatus;
  adminStatus: DeliveryStatus;
  visitorRecovered: boolean;
  adminRecovered: boolean;
  visitorDbBefore: string | null;
  adminDbBefore: string | null;
  visitorUncertain: boolean;
  adminUncertain: boolean;
}): { outcome: RetryOutcome; success: boolean; code: string; error?: string } {
  const { visitorClaimed, adminClaimed, visitorStatus, adminStatus, visitorRecovered, adminRecovered } =
    input;

  if (!visitorClaimed && !adminClaimed) {
    if (input.visitorUncertain || input.adminUncertain) {
      return {
        outcome: 'delivery_uncertain',
        success: true,
        code: 'DELIVERY_UNCERTAIN',
        error: 'לא ניתן לאמת את מצב השליחה הקודמת. נדרשת בדיקה לפני שליחה נוספת.',
      };
    }
    if (isAccepted(input.visitorDbBefore) && isAccepted(input.adminDbBefore)) {
      return { outcome: 'already_complete', success: true, code: 'ALREADY_COMPLETE' };
    }
    if (input.visitorDbBefore === 'sending' || input.adminDbBefore === 'sending') {
      return { outcome: 'in_progress', success: true, code: 'IN_PROGRESS' };
    }
    return { outcome: 'no_eligible_channels', success: true, code: 'NO_ELIGIBLE' };
  }

  const visitorOk = isAccepted(visitorStatus);
  const adminOk = isAccepted(adminStatus);
  const recoveredOnly =
    (visitorRecovered || adminRecovered) &&
    !(visitorClaimed && !visitorRecovered && visitorOk) &&
    !(adminClaimed && !adminRecovered && adminOk);

  if (visitorOk && adminOk) {
    if (visitorRecovered || adminRecovered) {
      return { outcome: 'recovered_prior_provider', success: true, code: 'RECOVERED' };
    }
    return { outcome: 'both_channels_sent', success: true, code: 'SENT' };
  }

  if (visitorOk || adminOk) {
    return { outcome: 'partial_sent', success: true, code: 'PARTIAL' };
  }

  if (recoveredOnly) {
    return { outcome: 'recovered_prior_provider', success: true, code: 'RECOVERED' };
  }

  if (isFailedLike(visitorStatus) || isFailedLike(adminStatus)) {
    return { outcome: 'all_failed', success: false, code: 'SEND_FAILED' };
  }

  return { outcome: 'no_eligible_channels', success: true, code: 'NO_ELIGIBLE' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'method_not_allowed', code: 'METHOD' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { inquiryId?: string; retry?: boolean };
    const inquiryId = body.inquiryId?.trim();
    const retry = body.retry === true;

    if (!inquiryId || !UUID_RE.test(inquiryId)) {
      return jsonResponse({ success: false, error: 'invalid_inquiry', code: 'VALIDATION' }, 400);
    }

    const admin = createAdminClient();

    if (retry) {
      const isAdmin = await requireAdminActor(req, admin);
      if (!isAdmin) {
        return jsonResponse({ success: false, error: 'forbidden', code: 'FORBIDDEN' }, 403);
      }
    }

    // Existence + claim via SECURITY DEFINER RPCs only (existing production schema).
    // Missing inquiry → empty claim rows → 404 without PII. Valid claim does not expose
    // visitor email/name/message to the HTTP caller.
    const maxAge = retry ? null : INITIAL_MAX_AGE_MINUTES;
    const visitorClaim = await claimSlot(admin, inquiryId, 'visitor', retry, maxAge);
    const adminClaim = await claimSlot(admin, inquiryId, 'admin', retry, maxAge);

    if (!visitorClaim && !adminClaim) {
      return jsonResponse({ success: false, error: 'not_found', code: 'NOT_FOUND' }, 404);
    }

    const visitorDbBefore = visitorClaim?.visitor_email_status ?? null;
    const adminDbBefore = adminClaim?.admin_email_status ?? null;

    let visitorStatus: DeliveryStatus =
      (visitorClaim?.visitor_email_status as DeliveryStatus) || 'pending';
    let adminStatus: DeliveryStatus =
      (adminClaim?.admin_email_status as DeliveryStatus) || 'pending';
    let visitorRecovered = false;
    let adminRecovered = false;
    let visitorAttemptedSend = false;
    let adminAttemptedSend = false;

    if (
      !retry &&
      visitorStatus === 'sent_to_provider' &&
      adminStatus === 'sent_to_provider' &&
      !visitorClaim?.claimed &&
      !adminClaim?.claimed
    ) {
      return jsonResponse({
        success: true,
        duplicate: true,
        visitorEmailStatus: 'duplicate_suppressed',
        adminEmailStatus: 'duplicate_suppressed',
        config: configFlags(),
      });
    }

    if (visitorClaim?.claimed && visitorClaim.claim_token) {
      const priorId = priorProviderId(visitorClaim.email_delivery, 'visitor');
      if (priorId) {
        visitorStatus = 'sent_to_provider';
        visitorRecovered = true;
        await finalizeSlot(admin, inquiryId, 'visitor', visitorClaim.claim_token, visitorStatus, {
          visitor: { status: visitorStatus, provider_id: priorId, recovered: true },
        });
      } else if (!visitorClaim.email?.trim()) {
        visitorStatus = 'skipped_no_recipient';
        await finalizeSlot(admin, inquiryId, 'visitor', visitorClaim.claim_token, visitorStatus, {
          visitor: { status: visitorStatus },
        });
      } else {
        visitorAttemptedSend = true;
        const safeName = escapeHtml(visitorClaim.full_name);
        const safeSubject = escapeHtml(visitorClaim.subject);
        const base = appBaseUrl();
        const visitorSend = await sendResendEmail({
          to: visitorClaim.email.trim().toLowerCase(),
          subject: 'קיבלנו את פנייתכם — NexEstate',
          idempotencyKey: visitorClaim.idempotency_key || undefined,
          html: `
            <div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;">
              <p>שלום ${safeName},</p>
              <p>פנייתכם בנושא «${safeSubject}» התקבלה אצל צוות NexEstate.</p>
              <p>נחזור אליכם לאחר בדיקה. אין צורך להשיב למייל זה.</p>
              <p style="font-size:13px;color:#64748b;"><a href="${base}/help">מרכז העזרה</a></p>
            </div>
          `.trim(),
        });
        const mapped = mapSend(visitorSend);
        visitorStatus = mapped.status;
        await finalizeSlot(admin, inquiryId, 'visitor', visitorClaim.claim_token, visitorStatus, {
          visitor: mapped,
        });
      }
    } else if (visitorClaim && !visitorClaim.claimed) {
      visitorStatus = (visitorClaim.visitor_email_status as DeliveryStatus) || visitorStatus;
      if (visitorStatus === 'sent_to_provider') visitorStatus = 'duplicate_suppressed';
    }

    const adminTo = adminRecipient();
    if (adminClaim?.claimed && adminClaim.claim_token) {
      const priorId = priorProviderId(adminClaim.email_delivery, 'admin');
      if (priorId) {
        adminStatus = 'sent_to_provider';
        adminRecovered = true;
        await finalizeSlot(admin, inquiryId, 'admin', adminClaim.claim_token, adminStatus, {
          admin: { status: adminStatus, provider_id: priorId, recovered: true },
        });
      } else if (!adminTo) {
        adminStatus = 'skipped_no_recipient';
        await finalizeSlot(admin, inquiryId, 'admin', adminClaim.claim_token, adminStatus, {
          admin: { status: adminStatus },
        });
      } else {
        adminAttemptedSend = true;
        const base = appBaseUrl();
        const safeSubject = escapeHtml(adminClaim.subject);
        const adminSend = await sendResendEmail({
          to: adminTo,
          subject: `פנייה חדשה מהאתר — ${adminClaim.inquiry_type}`,
          idempotencyKey: adminClaim.idempotency_key || undefined,
          html: `
            <div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;">
              <p>התקבלה פנייה חדשה באתר הציבורי.</p>
              <p><strong>סוג:</strong> ${escapeHtml(adminClaim.inquiry_type)}<br/>
              <strong>נושא:</strong> ${safeSubject}<br/>
              <strong>מקור:</strong> ${escapeHtml(adminClaim.source_path)}</p>
              <p><a href="${base}/admin/support">פתיחת פניות ותמיכה</a></p>
            </div>
          `.trim(),
        });
        const mapped = mapSend(adminSend);
        adminStatus = mapped.status;
        await finalizeSlot(admin, inquiryId, 'admin', adminClaim.claim_token, adminStatus, {
          admin: mapped,
        });
      }
    } else if (adminClaim && !adminClaim.claimed) {
      adminStatus = (adminClaim.admin_email_status as DeliveryStatus) || adminStatus;
      if (adminStatus === 'sent_to_provider') adminStatus = 'duplicate_suppressed';
    }

    // In-app claim is idempotent. Skip on pure retry no-ops to avoid pointless writes;
    // still run when this request claimed a channel (initial or productive retry).
    const didClaimWork = Boolean(visitorClaim?.claimed || adminClaim?.claimed);
    if (!retry || didClaimWork) {
      await admin.rpc('claim_public_inquiry_inapp_notify', { p_inquiry_id: inquiryId });
    }

    if (retry) {
      const visitorUncertain = isDeliveryUncertain(visitorClaim?.email_delivery, 'visitor');
      const adminUncertain = isDeliveryUncertain(adminClaim?.email_delivery, 'admin');
      const classified = classifyRetryOutcome({
        visitorClaimed: Boolean(visitorClaim?.claimed),
        adminClaimed: Boolean(adminClaim?.claimed),
        visitorStatus,
        adminStatus,
        visitorRecovered,
        adminRecovered,
        visitorDbBefore,
        adminDbBefore,
        visitorUncertain,
        adminUncertain,
      });

      return jsonResponse(
        {
          success: classified.success,
          outcome: classified.outcome,
          code: classified.code,
          duplicate: !visitorClaim?.claimed && !adminClaim?.claimed,
          visitorEmailStatus: visitorStatus,
          adminEmailStatus: adminStatus,
          channels: {
            visitor: {
              claimed: Boolean(visitorClaim?.claimed),
              status: visitorStatus,
              recovered: visitorRecovered,
              attemptedSend: visitorAttemptedSend,
              uncertain: visitorUncertain,
            },
            admin: {
              claimed: Boolean(adminClaim?.claimed),
              status: adminStatus,
              recovered: adminRecovered,
              attemptedSend: adminAttemptedSend,
              uncertain: adminUncertain,
            },
          },
          config: configFlags(),
          error:
            classified.outcome === 'delivery_uncertain'
              ? classified.error
              : classified.success
                ? undefined
                : 'לא הצלחנו לשלוח את המייל. ניתן לנסות שוב.',
        },
        classified.success ? 200 : 422,
      );
    }

    return jsonResponse({
      success: true,
      duplicate: !visitorClaim?.claimed && !adminClaim?.claimed,
      visitorEmailStatus: visitorStatus,
      adminEmailStatus: adminStatus,
      config: configFlags(),
    });
  } catch (err) {
    console.error('notify-public-inquiry', err instanceof Error ? err.message : 'unknown');
    return jsonResponse({ success: false, error: 'שגיאת שרת בשליחת ההודעות', code: 'INTERNAL' }, 500);
  }
});
