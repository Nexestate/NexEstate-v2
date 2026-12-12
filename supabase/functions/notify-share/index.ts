import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';
import { getShareAccessEmail } from '../_shared/email-templates.ts';
import { resolveNotifyTarget } from './notifyShareAuthorize.ts';
import { assertDeliveryAllowed, releaseDelivery } from './notifyShareDeliveryGuard.ts';
import { escapeHtml, parseNotifyRequest } from './notifyShareLogic.ts';

const PERMISSION_LABELS: Record<string, string> = {
  view: 'צפייה',
  edit: 'עריכה',
  admin: 'ניהול מלא',
};

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const admin = createAdminClient();
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const actorId = auth.user?.id;
  if (!actorId) return jsonResponse({ error: 'not_authenticated', code: 'not_authenticated' }, 401);

  const ref = parseNotifyRequest(await req.json().catch(() => null));
  if (!ref) return jsonResponse({ error: 'invalid_request', code: 'invalid_request' }, 400);

  try {
    const resolved = await resolveNotifyTarget(admin, actorId, ref);
    if (!resolved.ok) {
      console.warn('notify-share rejected', { actorId, kind: ref.kind, code: resolved.code });
      return jsonResponse({ error: resolved.code, code: resolved.code }, resolved.status);
    }
    const { target } = resolved;

    const now = Date.now();
    const guard = await assertDeliveryAllowed(admin, {
      actorId,
      ref,
      recipientHash: await sha256Hex(target.recipientEmail),
      propertyId: target.propertyId,
    }, now);
    if ('duplicate' in guard) return jsonResponse({ success: true, duplicate: true });
    if ('rateLimited' in guard) {
      console.warn('notify-share rate limited', { actorId, kind: ref.kind });
      return jsonResponse({ error: 'rate_limited', code: 'rate_limited', retryAfterSec: guard.retryAfterSec }, 429);
    }

    const [{ data: sharer }, { data: property }] = await Promise.all([
      admin.from('profiles').select('full_name').eq('id', actorId).maybeSingle(),
      admin.from('properties').select('title, address, city').eq('id', target.propertyId).maybeSingle(),
    ]);

    const base = appBaseUrl();
    const accessLink = target.isInvitation
      ? `${base}/register?email=${encodeURIComponent(target.recipientEmail)}`
      : `${base}/login`;
    const title = ((property?.title as string | undefined) ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 120) || 'נכס';
    const address = [property?.address, property?.city].filter(Boolean).join(', ');

    const html = getShareAccessEmail({
      recipientName: '',
      recipientEmail: escapeHtml(target.recipientEmail),
      sharedByName: escapeHtml((sharer?.full_name as string | undefined)?.trim() || 'משתמש NexEstate'),
      entityType: 'נכס',
      entityName: escapeHtml(title),
      entityAddress: address ? escapeHtml(address) : undefined,
      permissionLevel: PERMISSION_LABELS[target.permissionLevel] ?? PERMISSION_LABELS.view,
      accessLink: escapeHtml(accessLink),
      expiresAt: target.expiresAt
        ? new Date(target.expiresAt).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })
        : undefined,
      isInvitation: target.isInvitation,
    });

    const result = await sendResendEmail({
      to: target.recipientEmail,
      subject: target.isInvitation ? `הזמנה לנכס ב-NexEstate: ${title}` : `שותף איתך נכס ב-NexEstate: ${title}`,
      html,
    });

    if (!result.ok) {
      console.warn('notify-share delivery failed', { actorId, kind: ref.kind });
      await releaseDelivery(admin, { actorId, ref }, now);
      return jsonResponse({ success: false, warning: 'email_not_sent', code: 'email_not_sent' });
    }
    return jsonResponse({ success: true });
  } catch (err) {
    console.error('notify-share error', { actorId, kind: ref.kind, message: err instanceof Error ? err.message : 'unknown' });
    return jsonResponse({ error: 'internal_error', code: 'internal_error' }, 500);
  }
});
