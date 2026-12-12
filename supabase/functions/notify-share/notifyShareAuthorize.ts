import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { isActive, normalizeEmail, type NotifyTargetRef } from './notifyShareLogic.ts';

export type NotifyTarget = {
  propertyId: string;
  recipientEmail: string;
  permissionLevel: string;
  isInvitation: boolean;
  expiresAt: string | null;
};

export type ResolveResult =
  | { ok: true; target: NotifyTarget }
  | { ok: false; status: 403 | 409; code: 'not_authorized' | 'not_active' };

const FORBIDDEN = { ok: false, status: 403, code: 'not_authorized' } as const;
const INACTIVE = { ok: false, status: 409, code: 'not_active' } as const;

/** Owner / broker of the property, a current admin-level share holder, or a platform admin. */
export async function actorControlsProperty(
  admin: SupabaseClient,
  actorId: string,
  propertyId: string,
  now = Date.now(),
): Promise<boolean> {
  const { data: property } = await admin
    .from('properties')
    .select('broker_id, owner_id')
    .eq('id', propertyId)
    .maybeSingle();
  if (!property) return false;
  if (property.broker_id === actorId || property.owner_id === actorId) return true;

  const { data: share } = await admin
    .from('property_shares')
    .select('permission_level, expires_at')
    .eq('property_id', propertyId)
    .eq('shared_with', actorId)
    .maybeSingle();
  if (share?.permission_level === 'admin' && isActive(share.expires_at as string | null, now)) return true;

  const { data: profile } = await admin.from('profiles').select('role').eq('id', actorId).maybeSingle();
  return profile?.role === 'admin' || profile?.role === 'superadmin';
}

/** Only the inviter / sharer of a live record that they still control may trigger its notification. */
export async function resolveNotifyTarget(
  admin: SupabaseClient,
  actorId: string,
  ref: NotifyTargetRef,
  now = Date.now(),
): Promise<ResolveResult> {
  if (ref.kind === 'invite') {
    const { data: invite } = await admin
      .from('pending_invites')
      .select('property_id, email, invited_by, permission_level, status, expires_at')
      .eq('id', ref.id)
      .maybeSingle();
    if (!invite || invite.invited_by !== actorId || !invite.property_id || !invite.email) return FORBIDDEN;
    if ((invite.status ?? 'pending') !== 'pending' || !isActive(invite.expires_at as string | null, now)) {
      return INACTIVE;
    }
    if (!(await actorControlsProperty(admin, actorId, invite.property_id as string, now))) return FORBIDDEN;
    return {
      ok: true,
      target: {
        propertyId: invite.property_id as string,
        recipientEmail: normalizeEmail(invite.email as string),
        permissionLevel: invite.permission_level as string,
        isInvitation: true,
        expiresAt: (invite.expires_at as string | null) ?? null,
      },
    };
  }

  const { data: share } = await admin
    .from('property_shares')
    .select('property_id, shared_by, shared_with, permission_level, expires_at')
    .eq('id', ref.id)
    .maybeSingle();
  if (!share || share.shared_by !== actorId) return FORBIDDEN;
  if (!isActive(share.expires_at as string | null, now)) return INACTIVE;
  if (!(await actorControlsProperty(admin, actorId, share.property_id as string, now))) return FORBIDDEN;
  const { data: recipient } = await admin
    .from('profiles')
    .select('email')
    .eq('id', share.shared_with)
    .maybeSingle();
  if (!recipient?.email) return INACTIVE;
  return {
    ok: true,
    target: {
      propertyId: share.property_id as string,
      recipientEmail: normalizeEmail(recipient.email as string),
      permissionLevel: share.permission_level as string,
      isInvitation: false,
      expiresAt: (share.expires_at as string | null) ?? null,
    },
  };
}
