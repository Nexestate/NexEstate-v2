/**
 * WP-BACKUP Wave 2 — retention tiers (design defaults; owner approval before production).
 */

/** @type {{ daily: number; weekly: number; monthly: number }} */
export const RETENTION_DEFAULTS = Object.freeze({
  daily: 7,
  weekly: 4,
  monthly: 6,
});

/**
 * @param {{ id: string; capturedAt: string; tier?: 'daily' | 'weekly' | 'monthly' }} item
 * @param {Date} now
 * @param {typeof RETENTION_DEFAULTS} policy
 */
export function isExpired(item, now, policy = RETENTION_DEFAULTS) {
  const captured = new Date(item.capturedAt);
  if (Number.isNaN(captured.getTime())) return true;
  const ageDays = (now.getTime() - captured.getTime()) / 86_400_000;
  const tier = item.tier ?? 'daily';
  const limit =
    tier === 'monthly' ? policy.monthly * 30 : tier === 'weekly' ? policy.weekly * 7 : policy.daily;
  return ageDays > limit;
}

/**
 * @param {Array<{ id: string; capturedAt: string; tier?: string }>} items
 * @param {Date} [now]
 */
export function planRetentionPrune(items, now = new Date(), policy = RETENTION_DEFAULTS) {
  const keep = [];
  const prune = [];
  for (const item of items) {
    if (isExpired(item, now, policy)) prune.push(item);
    else keep.push(item);
  }
  return { keep, prune, policy };
}