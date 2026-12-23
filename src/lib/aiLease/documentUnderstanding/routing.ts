import { measureLeaseTextSignals } from '../documentTextSignals';
import type { AiLeaseExtraction } from '../types';
import type { DocumentUnderstandingProviderId } from './types';

export type DocumentRouteReason =
  | 'local_default'
  | 'weak_text'
  | 'missing_critical'
  | 'contradiction'
  | 'complex_document';

export type DocumentRouteDecision = {
  providerId: DocumentUnderstandingProviderId;
  localOnly: true;
  reasons: DocumentRouteReason[];
  recommendExternalReview: boolean;
};

const CRITICAL_KEYS = ['monthly_rent', 'start_date', 'end_date'] as const;

/** Routing stays local until the owner approves an external provider. */
export function routeLeaseDocumentUnderstanding(input: {
  text: string;
  pageCount: number;
  extraction?: AiLeaseExtraction | null;
}): DocumentRouteDecision {
  const reasons: DocumentRouteReason[] = ['local_default'];
  const signals = measureLeaseTextSignals(input.text);
  if (signals.signalScore < 5 || signals.compactLen < 80) reasons.push('weak_text');
  if (input.pageCount >= 8) reasons.push('complex_document');
  const fields = input.extraction?.fields;
  if (fields) {
    const missing = CRITICAL_KEYS.some((key) => fields[key]?.value == null);
    if (missing) reasons.push('missing_critical');
    const contradiction = Object.values(fields).some(
      (field) => field && typeof field === 'object' && 'alternate_values' in field && Array.isArray(field.alternate_values) && field.alternate_values.length > 0,
    );
    if (contradiction) reasons.push('contradiction');
  }
  return {
    providerId: 'local-heuristic',
    localOnly: true,
    reasons,
    recommendExternalReview: reasons.some((reason) => reason !== 'local_default'),
  };
}
