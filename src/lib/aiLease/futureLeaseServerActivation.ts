import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';
import { businessTodayYmd } from '../datetimeIl';
import { isDemoMode, isMissingRpc, requireSupabase } from '../services/serviceHelpers';

export const FUTURE_LEASES_ACTIVATED_EVENT = 'nexestate:future-leases-activated';

export type FutureLeaseServerActivationResult = {
  attempted: boolean;
  activatedLeaseIds: string[];
  blockedReasonHe: string | null;
};

const inFlight = new Map<string, Promise<FutureLeaseServerActivationResult>>();

function blockedMessages(blocked: unknown): string | null {
  if (!Array.isArray(blocked) || blocked.length === 0) return null;
  return blocked
    .map((row) => {
      if (!row || typeof row !== 'object') return 'חוזה עתידי נחסם.';
      const item = row as { error?: string; result?: { reason?: string } };
      return item.error || item.result?.reason || 'חוזה עתידי נחסם ולא הוחלף שוכר.';
    })
    .join(' · ');
}

/**
 * Activates due future leases through the held RPC.
 * Runs only when persist is explicitly enabled. Does not write while the flag is off.
 * Concurrent callers share one in-flight request. The RPC itself is idempotent.
 */
export async function activateDueFutureLeasesOnServerIfPersistEnabled(
  userId: string,
): Promise<FutureLeaseServerActivationResult> {
  if (!userId || isDemoMode() || !isAiLeasePersistToDatabaseEnabled()) {
    return { attempted: false, activatedLeaseIds: [], blockedReasonHe: null };
  }
  const pending = inFlight.get(userId);
  if (pending) return pending;

  const request = (async (): Promise<FutureLeaseServerActivationResult> => {
    const client = requireSupabase();
    const today = businessTodayYmd();
    const batch = await client.rpc('activate_due_future_leases_batch', { p_approved: true });
    if (!batch.error && batch.data?.ok === true && Array.isArray(batch.data.activated)) {
      const ids: unknown[] = batch.data.activated;
      const activated = [...new Set(ids.filter((id): id is string => typeof id === 'string'))];
      const result = {
        attempted: true,
        activatedLeaseIds: activated,
        blockedReasonHe: blockedMessages(batch.data.blocked),
      };
      if (activated.length > 0 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(FUTURE_LEASES_ACTIVATED_EVENT, { detail: result }));
      }
      return result;
    }

    if (!batch.error || !isMissingRpc(batch.error)) {
      return { attempted: true, activatedLeaseIds: [], blockedReasonHe: 'בדיקת חוזים עתידיים נכשלה. יש לבדוק את מצב החוזים בשרת.' };
    }
    const { data, error } = await client
      .from('leases')
      .select('id')
      .eq('is_active', false)
      .lte('start_date', today)
      .is('terminated_date', null)
      .or(`end_date.is.null,end_date.gte.${today}`);
    if (error) return { attempted: true, activatedLeaseIds: [], blockedReasonHe: 'לא ניתן לקרוא חוזים עתידיים מהשרת.' };
    const activatedLeaseIds: string[] = [];
    const blocked: string[] = [];
    for (const row of data ?? []) {
      const { data: outcome, error: rpcError } = await client.rpc('activate_due_future_lease_atomic', {
        p_lease_id: row.id,
        p_approved: true,
      });
      if (rpcError) {
        blocked.push(isMissingRpc(rpcError) ? 'הפעלת חוזה עתידי בשרת עדיין לא הוחלה.' : rpcError.message);
        break;
      }
      if (outcome?.ok === true && !outcome.replayed) activatedLeaseIds.push(row.id);
      if (outcome?.ok !== true) blocked.push('השרת לא אישר הפעלת חוזה עתידי. יש לבדוק את ההיסטוריה.');
    }

    const result = { attempted: true, activatedLeaseIds, blockedReasonHe: blocked.join(' · ') || null };
    if (activatedLeaseIds.length > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(FUTURE_LEASES_ACTIVATED_EVENT, { detail: result }));
    }
    return result;
  })().catch(() => {
    return { attempted: true, activatedLeaseIds: [], blockedReasonHe: 'לא ניתן לאמת את מצב החוזים מול השרת.' };
  }).finally(() => {
    inFlight.delete(userId);
  });
  inFlight.set(userId, request);
  return request;
}

export async function cancelFutureLeaseOnServerIfPersistEnabled(input: {
  leaseId: string;
  reason: string;
  approved: boolean;
}): Promise<{ attempted: boolean; saved: boolean; blockedReasonHe: string | null }> {
  if (!input.leaseId || isDemoMode() || !isAiLeasePersistToDatabaseEnabled()) {
    return { attempted: false, saved: false, blockedReasonHe: 'ביטול חוזה עתידי בשרת כבוי כל עוד persist כבוי.' };
  }
  if (!input.approved || !input.reason.trim()) {
    return { attempted: true, saved: false, blockedReasonHe: 'ביטול חוזה עתידי דורש אישור מפורש וסיבה.' };
  }
  const client = requireSupabase();
  const { data, error } = await client.rpc('cancel_future_lease_atomic', {
    p_lease_id: input.leaseId,
    p_approved: true,
    p_reason: input.reason,
  });
  if (error) {
    return { attempted: true, saved: false, blockedReasonHe: `ביטול חוזה עתידי נעצר: ${error.message}` };
  }
  if (data?.ok !== true) {
    return { attempted: true, saved: false, blockedReasonHe: 'השרת לא אישר את ביטול החוזה העתידי.' };
  }
  return { attempted: true, saved: true, blockedReasonHe: null };
}
