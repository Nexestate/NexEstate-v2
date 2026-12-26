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

function persistErrorHe(message: string): string {
  if (/lease persist writes are not approved/.test(message)) {
    return 'כתיבה עסקית בשרת עדיין לא אושרה. לא נשמרו נתונים חלקיים.';
  }
  if (/later business operations exist/.test(message)) {
    return 'בוצעו פעולות מאוחרות יותר על אותו חוזה או אותה יחידה. אין לשחזר מצב ישן לפני בדיקה ופתרון מתאים.';
  }
  if (/no longer matches the saved operation/.test(message)) {
    return 'המצב העסקי השתנה מאז הפעולה. השחזור נעצר כדי לא לדרוס מצב חדש.';
  }
  if (/idempotency key reused with a different payload/.test(message)) {
    return 'אותו מפתח שמירה נשלח עם נתונים שונים. הפעולה נעצרה.';
  }
  if (/correction is not supported/.test(message)) {
    return 'סוג הפעולה אינו נתמך לתיקון. לא דווח על תיקון מוצלח.';
  }
  if (/tenant reassignment requires/.test(message)) {
    return 'עדכון חוזה אינו מחליף שוכר. יש לבחור החלפת שוכר מאושרת.';
  }
  return `הפעולה נעצרה: ${message}. לא נשמרו נתונים חלקיים.`;
}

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
      blockedReasonHe: persistErrorHe(error.message),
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
  const { data, error } = await client.rpc('correct_lease_import_atomic', {
    p_history_id: input.historyId,
    p_reason: input.reason,
    p_approved: true,
  });
  if (error) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: persistErrorHe(error.message),
      snapshotKey: null,
    };
  }
  if (data?.ok !== true) {
    return { attempted: true, saved: false, blockedReasonHe: 'השרת לא אישר את התיקון. בדקו את ההיסטוריה.', snapshotKey: null };
  }
  return { attempted: true, saved: true, blockedReasonHe: null, snapshotKey: null };
}
