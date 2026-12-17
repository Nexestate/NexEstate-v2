import type { AiLeaseFieldDecisionState, AiLeaseFieldDiff, AiLeaseReconcileFieldKey } from './types';

export type AiLeaseReconcileDecisions = Partial<Record<AiLeaseReconcileFieldKey, AiLeaseFieldDecisionState>>;

/**
 * ממזג החלטות אנושיות לתוך פריטי diff — אישור מותר רק אם השדה לא חסום ליישום.
 */
export function mergeReconcileDecisions(
  items: AiLeaseFieldDiff[],
  decisions: AiLeaseReconcileDecisions,
): AiLeaseFieldDiff[] {
  return items.map((item) => {
    const decision = decisions[item.field] ?? 'pending';
    if (decision === 'rejected') {
      return { ...item, humanApprove: false };
    }
    if (decision === 'approved' && !item.applyBlocked) {
      return { ...item, humanApprove: true };
    }
    return { ...item, humanApprove: false };
  });
}

export function countPendingDecisions(
  items: AiLeaseFieldDiff[],
  decisions: AiLeaseReconcileDecisions,
): number {
  return items.filter((item) => {
    if (item.status === 'unchanged' || item.status === 'missing_in_extraction') return false;
    const d = decisions[item.field] ?? 'pending';
    return d === 'pending';
  }).length;
}