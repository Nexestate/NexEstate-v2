import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { NotifyShareBody } from './notifyShareLogic.ts';
import { normalizeEmail } from './notifyShareLogic.ts';

const SHARE_MANAGE_LEVELS = new Set(['edit', 'admin']);

export async function actorCanManageProperty(
  admin: SupabaseClient,
  actorId: string,
  propertyId: string,
): Promise<boolean> {
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', actorId)
    .maybeSingle();
  const role = profile?.role as string | undefined;
  if (role === 'admin' || role === 'superadmin') return true;

  const { data: property } = await admin
    .from('properties')
    .select('broker_id, owner_id')
    .eq('id', propertyId)
    .maybeSingle();
  if (!property) return false;
  if (property.broker_id === actorId || property.owner_id === actorId) return true;

  const { data: share } = await admin
    .from('property_shares')
    .select('permission_level')
    .eq('property_id', propertyId)
    .eq('shared_with', actorId)
    .maybeSingle();

  const level = (share?.permission_level as string | undefined)?.toLowerCase();
  return Boolean(level && SHARE_MANAGE_LEVELS.has(level));
}

export async function verifyShareOrInviteExists(
  admin: SupabaseClient,
  actorId: string,
  body: NotifyShareBody,
): Promise<boolean> {
  const email = normalizeEmail(body.recipientEmail);
  const propertyId = body.entityId;

  if (body.isInvitation) {
    const { data: invite } = await admin
      .from('pending_invites')
      .select('id, permission_level, intended_role')
      .eq('property_id', propertyId)
      .eq('invited_by', actorId)
      .eq('email', email)
      .eq('status', 'pending')
      .maybeSingle();
    if (!invite) return false;
    const level = (body.permissionLevel || '').toLowerCase();
    if (level && invite.permission_level && invite.permission_level !== level) return false;
    return true;
  }

  const { data: recipient } = await admin
    .from('profiles')
    .select('id, email')
    .ilike('email', email)
    .maybeSingle();
  if (!recipient?.id) return false;

  const { data: share } = await admin
    .from('property_shares')
    .select('id, shared_by, shared_with, permission_level')
    .eq('property_id', propertyId)
    .eq('shared_by', actorId)
    .eq('shared_with', recipient.id)
    .maybeSingle();

  if (!share) return false;
  const level = (body.permissionLevel || '').toLowerCase();
  if (level && share.permission_level && share.permission_level !== level) return false;
  if (recipient.email && normalizeEmail(recipient.email) !== email) return false;
  return true;
}