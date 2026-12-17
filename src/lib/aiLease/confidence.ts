export type AiLeaseConfidenceTier = 'low' | 'medium' | 'high';

export const AI_LEASE_CONFIDENCE_THRESHOLDS = {
  medium: 0.7,
  high: 0.85,
} as const;

/** מסלול UI לניהול סף ביטחון — לא משפיע על כתיבה ל-DB בשלב 1. */
export const AI_LEASE_DEFAULT_MIN_BULK_APPROVE = 0.85;

export function tierFromConfidence(confidence: number | undefined): AiLeaseConfidenceTier {
  if (confidence === undefined || Number.isNaN(confidence)) return 'low';
  if (confidence >= AI_LEASE_CONFIDENCE_THRESHOLDS.high) return 'high';
  if (confidence >= AI_LEASE_CONFIDENCE_THRESHOLDS.medium) return 'medium';
  return 'low';
}

export function confidencePercent(confidence: number | undefined): string {
  if (confidence === undefined) return '—';
  return `${Math.round(confidence * 100)}%`;
}

export function passesMinConfidence(confidence: number | undefined, min: number): boolean {
  return confidence !== undefined && confidence >= min;
}