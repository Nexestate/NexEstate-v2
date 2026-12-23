import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';
import { businessTodayYmd } from '../datetimeIl';
import { isDemoMode, isMissingRelation, isMissingRpc, requireSupabase } from '../services/serviceHelpers';

export type FutureLeaseServerActivationResult = {
  attempted: boolean;
  activatedLeaseIds: string[];
  blockedReasonHe: string | null;
};

/**
 * Activates due future leases through the held RPC.
 * Runs only when persist is explicitly enabled. Does not write while the flag is off.
 */
export async function activateDueFutureLeasesOnServerIfPersistEnabled(
  userId: string,
): Promise<FutureLeaseServerActivationResult> {
  if (!userId || isDemoMode() || !isAiLeasePersistToDatabaseEnabled()) {
    return { attempted: false, activatedLeaseIds: [], blockedReasonHe: null };
  }

  const client = requireSupabase();
  const today = businessTodayYmd();
  const { data, error } = await client
    .from('leases')
    .select('id, start_date, is_active, terminated_date, manager_id')
    .eq('manager_id', userId)
    .eq('is_active', false)
    .lte('start_date', today)
    .is('terminated_date', null);

  if (error) {
    if (isMissingRelation(error)) {
      return { attempted: true, activatedLeaseIds: [], blockedReasonHe: 'לא ניתן לקרוא חוזים עתידיים מהשרת.' };
    }
    return {
      attempted: true,
      activatedLeaseIds: [],
      blockedReasonHe: 'בדיקת חוזים עתידיים נכשלה. לא הוחלף שוכר.',
    };
  }

  const batch = await client.rpc('activate_due_future_leases_batch', { p_approved: true });
  if (!batch.error && batch.data && typeof batch.data === 'object') {
    const activated = Array.isArray((batch.data as { activated?: unknown }).activated)
      ? ((batch.data as { activated: string[] }).activated)
      : [];
    return { attempted: true, activatedLeaseIds: activated, blockedReasonHe: null };
  }

  const activatedLeaseIds: string[] = [];
  for (const row of data ?? []) {
    const { error: rpcError } = await client.rpc('activate_due_future_lease_atomic', {
      p_lease_id: row.id,
      p_approved: true,
    });
    if (rpcError) {
      if (isMissingRpc(rpcError)) {
        return {
          attempted: true,
          activatedLeaseIds,
          blockedReasonHe: 'הפעלת חוזה עתידי בשרת עדיין לא הוחלה.',
        };
      }
      return {
        attempted: true,
        activatedLeaseIds,
        blockedReasonHe: `הפעלת חוזה עתידי נעצרה: ${rpcError.message}`,
      };
    }
    activatedLeaseIds.push(row.id);
  }

  return { attempted: true, activatedLeaseIds, blockedReasonHe: null };
}
