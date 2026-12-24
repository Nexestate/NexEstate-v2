import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';
import { isDemoMode, isMissingRelation, isMissingRpc, requireSupabase } from '../services/serviceHelpers';
import type { IsolatedAtomicSaveResult, IsolatedBusinessState } from './isolatedAtomicSave';
import { buildLeaseImportAtomicPayload } from './leaseImportPersistPlan';

export type LeaseImportPersistOutcome = {
  attempted: boolean;
  saved: boolean;
  blockedReasonHe: string | null;
  snapshotKey: string | null;
};

async function historyTableReady(): Promise<boolean> {
  const client = requireSupabase();
  const { error } = await client.from('lease_rental_history').select('id').limit(1);
  if (!error) return true;
  if (isMissingRelation(error)) return false;
  throw error;
}

export async function persistLeaseImportIfEnabled(input: {
  userId: string;
  persistEnabled?: boolean;
  before: IsolatedBusinessState;
  result: IsolatedAtomicSaveResult;
  retroactiveApproved?: boolean;
}): Promise<LeaseImportPersistOutcome> {
  const persistEnabled = input.persistEnabled ?? isAiLeasePersistToDatabaseEnabled();
  if (!persistEnabled || isDemoMode()) {
    return {
      attempted: false,
      saved: false,
      blockedReasonHe: persistEnabled ? null : 'כתיבה עסקית לשרת כבויה. השמירה נשארת בסביבה המבודדת.',
      snapshotKey: null,
    };
  }

  let historyReady = false;
  try {
    historyReady = await historyTableReady();
  } catch (error) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: error instanceof Error ? error.message : 'בדיקת טבלת ההיסטוריה נכשלה.',
      snapshotKey: null,
    };
  }

  const built = buildLeaseImportAtomicPayload({
    persistEnabled: true,
    historyTableReady: historyReady,
    before: input.before,
    result: input.result,
    retroactiveApproved: input.retroactiveApproved,
  });
  if (!built.ok) {
    return { attempted: true, saved: false, blockedReasonHe: built.blockedReasonHe, snapshotKey: null };
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('apply_lease_import_atomic', { p_payload: built.payload });
  const savedLeaseId =
    data && typeof data === 'object' && typeof (data as { lease_id?: unknown }).lease_id === 'string'
      ? (data as { lease_id: string }).lease_id
      : built.payload.lease_id;
  // apply_lease_import_atomic (held Stage 3+) applies contract_fields in the same transaction when present.
  // Fallback RPC below only when an older atomic build without inline fields is still deployed.
  if (!error && savedLeaseId && built.payload.contract_fields && Object.keys(built.payload.contract_fields).length > 0) {
    const { error: fieldsError } = await client.rpc('apply_lease_contract_fields', {
      p_lease_id: savedLeaseId,
      p_fields: built.payload.contract_fields,
    });
    if (fieldsError && !isMissingRpc(fieldsError)) {
      return {
        attempted: true,
        saved: false,
        blockedReasonHe: fieldsError.message.includes('apply_lease_contract_fields is not available')
          ? 'שדות החוזה הנוספים דורשים החלת מיגרציית השדות לפני persist.'
          : `השמירה נכשלה: שדות החוזה לא נכתבו באותה טרנזקציה — ${fieldsError.message}`,
        snapshotKey: null,
      };
    }
  }
  if (error) {
    if (isMissingRpc(error) || isMissingRelation(error)) {
      return {
        attempted: true,
        saved: false,
        blockedReasonHe: 'שמירה אטומית בשרת עדיין לא הוחלה. אין כתיבה חלקית מהלקוח.',
        snapshotKey: null,
      };
    }
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: `השמירה לשרת נעצרה: ${error.message}. לא נשמרו נתונים חלקיים.`,
      snapshotKey: null,
    };
  }

  const ok = Boolean(data && typeof data === 'object' && (data as { ok?: boolean }).ok);
  if (!ok) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: 'השמירה האטומית לא הושלמה. החוזים במערכת לא סומנו כמעודכנים.',
      snapshotKey: null,
    };
  }

  return { attempted: true, saved: true, blockedReasonHe: null, snapshotKey: null };
}

export async function correctLeaseImportIfEnabled(input: {
  historyId: string;
  reason: string;
  approved: boolean;
  persistEnabled?: boolean;
}): Promise<LeaseImportPersistOutcome> {
  const persistEnabled = input.persistEnabled ?? isAiLeasePersistToDatabaseEnabled();
  if (!persistEnabled || isDemoMode()) {
    return {
      attempted: false,
      saved: false,
      blockedReasonHe: 'תיקון שמירה עסקית כבוי כל עוד דגל persist כבוי.',
      snapshotKey: null,
    };
  }
  if (!input.approved || !input.reason.trim()) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: 'תיקון פעולה עסקית דורש אישור מפורש וסיבה.',
      snapshotKey: null,
    };
  }
  const client = requireSupabase();
  const { error } = await client.rpc('correct_lease_import_atomic', {
    p_history_id: input.historyId,
    p_reason: input.reason,
    p_approved: true,
  });
  if (error) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: `התיקון נעצר: ${error.message}`,
      snapshotKey: null,
    };
  }
  return { attempted: true, saved: true, blockedReasonHe: null, snapshotKey: null };
}
