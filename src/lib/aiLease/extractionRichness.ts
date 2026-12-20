import type { AiLeaseExtraction } from './types';
import { assessExtractionQuality } from './extractionQuality';

/** Rough richness score for comparing scans / pipeline upgrades (higher is better). */
export function extractionRichnessScore(extraction: AiLeaseExtraction | null | undefined): number {
  if (!extraction) return 0;
  const q = assessExtractionQuality({ extraction, queueStatus: 'ready' });
  let score = q.detectedGroups.length * 4;
  const h = extraction.tenant_hint;
  if (h.company_number) score += 3;
  if (h.company_name) score += 2;
  if (h.display_name && h.display_name !== 'לא זוהה שם שוכר') score += 3;
  const f = extraction.fields;
  if (f.net_area_sqm?.value != null) score += 2;
  if (f.rent_per_sqm?.value != null) score += 2;
  if (f.property_address?.value) score += 2;
  if (f.vat_rate?.value != null || f.vat_display?.value) score += 1;
  return score;
}

export function isRicherExtraction(
  candidate: AiLeaseExtraction | null | undefined,
  baseline: AiLeaseExtraction | null | undefined,
): boolean {
  return extractionRichnessScore(candidate) >= extractionRichnessScore(baseline);
}