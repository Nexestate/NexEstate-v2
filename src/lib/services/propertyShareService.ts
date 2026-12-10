import { isDemoMode, requireSupabase } from './serviceHelpers';
import type { PermissionLevel } from '../permissions';

export type PropertyAccessInviteInput = {
  propertyId: string;
  email: string;
  permissionLevel: PermissionLevel;
  sharedBy: string;
  intendedRole?: string;
  recipientName?: string;
  /** When true, only DB invite/share — no outbound email (QA-safe). */
  skipNotify?: boolean;
};

export async function grantPropertyAccess(
  input: PropertyAccessInviteInput,
): Promise<{ ok: boolean; error?: string; isInvitation?: boolean }> {
  if (isDemoMode()) {
    return { ok: true, isInvitation: true };
  }

  const client = requireSupabase();
  const email = input.email.trim().toLowerCase();
  if (!email) return { ok: false, error: 'נדרש אימייל' };

  const { data: userProfile, error: userError } = await client
    .from('profiles')
    .select('id, email, full_name')
    .ilike('email', email)
    .maybeSingle();

  if (userError) return { ok: false, error: 'שגיאה בחיפוש משתמש' };

  if (!userProfile) {
    const { data: existingInvite } = await client
      .from('pending_invites')
      .select('id')
      .eq('property_id', input.propertyId)
      .eq('email', email)
      .eq('status', 'pending')
      .maybeSingle();

    if (existingInvite) return { ok: false, error: 'כבר נשלחה הזמנה לכתובת זו' };

    const { error: inviteError } = await client.from('pending_invites').insert({
      property_id: input.propertyId,
      invited_by: input.sharedBy,
      email,
      permission_level: input.permissionLevel,
      status: 'pending',
      intended_role: input.intendedRole || 'partner',
    });

    if (inviteError) return { ok: false, error: 'שגיאה ביצירת הזמנה (בדוק הרשאות)' };
    return { ok: true, isInvitation: true };
  }

  const { data: existing } = await client
    .from('property_shares')
    .select('id')
    .eq('property_id', input.propertyId)
    .eq('shared_with', userProfile.id)
    .maybeSingle();

  if (existing) return { ok: false, error: 'הנכס כבר משותף עם משתמש זה' };

  const { error: insertError } = await client.from('property_shares').insert({
    property_id: input.propertyId,
    shared_with: userProfile.id,
    shared_by: input.sharedBy,
    permission_level: input.permissionLevel,
    expires_at: null,
  });

  if (insertError) return { ok: false, error: 'שגיאה ביצירת שיתוף' };
  return { ok: true, isInvitation: false };
}