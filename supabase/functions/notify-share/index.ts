import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';
import { getShareAccessEmail } from '../_shared/email-templates.ts';
import { actorCanManageProperty, verifyShareOrInviteExists } from './notifyShareAuthorize.ts';
import { assertDeliveryAllowed } from './notifyShareDeliveryGuard.ts';
import {
  buildIdempotencyKey,
  detectImpersonationAttempt,
  validateNotifyShareBody,
  type NotifyShareBody,
} from './notifyShareLogic.ts';

const PERMISSION_LABELS: Record<string, string> = {
  view: 'צפייה',
  edit: 'עריכה',
  admin: 'ניהול מלא',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  if (Deno.env.get('NOTIFY_SHARE_DISABLED') === 'true') {
    return jsonResponse({ error: 'Share notifications temporarily disabled' }, 503);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const body = (await req.json()) as NotifyShareBody;
    const validationError = validateNotifyShareBody(body);
    if (validationError) {
      return jsonResponse({ error: 'Invalid request' }, 400);
    }

    const userClient = createUserClient(authHeader);
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const actorId = userData.user.id;

    if (detectImpersonationAttempt(body, actorId)) {
      return jsonResponse({ error: 'Forbidden' }, 403);
    }

    const admin = createAdminClient();

    if (!(await actorCanManageProperty(admin, actorId, body.entityId))) {
      return jsonResponse({ error: 'Forbidden' }, 403);
    }

    if (!(await verifyShareOrInviteExists(admin, actorId, body))) {
      return jsonResponse({ error: 'Forbidden' }, 403);
    }

    const recipientEmail = body.recipientEmail.trim().toLowerCase();
    const idemKey = buildIdempotencyKey(actorId, body);

    let delivery;
    try {
      delivery = await assertDeliveryAllowed(admin, {
        actorId,
        idempotencyKey: idemKey,
        recipientEmail,
        entityId: body.entityId,
        isInvitation: body.isInvitation,
      });
    } catch {
      return jsonResponse({ error: 'Service unavailable' }, 503);
    }

    if ('duplicate' in delivery) {
      return jsonResponse({ success: true, duplicate: true });
    }
    if ('rateLimited' in delivery) {
      return jsonResponse({ error: 'Too many requests', retryAfterSec: delivery.retryAfterSec }, 429);
    }

    const { data: sharer } = await admin
      .from('profiles')
      .select('full_name, email')
      .eq('id', actorId)
      .maybeSingle();

    const sharedByName = sharer?.full_name || sharer?.email || 'משתמש NexEstate';
    const base = appBaseUrl();
    const accessLink = body.isInvitation
      ? `${base}/register?email=${encodeURIComponent(recipientEmail)}`
      : `${base}/login`;
    const permissionLabel =
      PERMISSION_LABELS[body.permissionLevel.toLowerCase()] || body.permissionLevel;

    const { data: propertyRow } = await admin
      .from('properties')
      .select('address, city')
      .eq('id', body.entityId)
      .maybeSingle();

    const entityAddress = [propertyRow?.address, propertyRow?.city].filter(Boolean).join(', ');

    const html = getShareAccessEmail({
      recipientName: body.recipientName || '',
      recipientEmail,
      sharedByName,
      entityType: body.entityType || 'נכס',
      entityName: body.entityName,
      entityAddress: entityAddress || undefined,
      permissionLevel: permissionLabel,
      intendedRole: body.intendedRole,
      accessLink,
      expiresAt: body.expiresAt,
      isInvitation: body.isInvitation,
    });

    const subject = body.isInvitation
      ? `הזמנה לשתף נכס: ${body.entityName}`
      : `שותף איתך נכס: ${body.entityName}`;

    const result = await sendResendEmail({
      to: recipientEmail,
      subject,
      html,
    });

    // Soft-fail: share/invite already created on client
    if (!result.ok) {
      return jsonResponse({
        success: false,
        warning: result.error || 'Email not sent',
      });
    }

    return jsonResponse({ success: true, emailId: result.id });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});
