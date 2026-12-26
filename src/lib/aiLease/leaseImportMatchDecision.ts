import type { AiLeaseMatchSuggestion } from './mockMatchCatalog';
import { identifierTenantHit } from './matchLeaseRecords';

export type ConsolidatedMatchDecision = {
  certain: boolean;
  headlineHe: string;
  explanationHe: string;
  suppressCreateTenant: boolean;
  suppressCreateUnit: boolean;
  showCandidatePicker: boolean;
  topScore: number | null;
};

const CERTAIN_SCORE = 48;

/**
 * Single card for entity match — prefer ח.פ./ת.ז./email over name-only.
 */
export function buildConsolidatedMatchDecision(suggestion: AiLeaseMatchSuggestion | null | undefined): ConsolidatedMatchDecision | null {
  if (!suggestion) return null;
  const tenantTop = suggestion.tenantCandidates?.[0];
  const tenantSecond = suggestion.tenantCandidates?.[1];
  const idHit = tenantTop && /ח\.פ\.|ת\.ז\.|דוא|טלפון/.test(tenantTop.reasonHe);
  const certainTenant = Boolean(suggestion.refs.tenant_id) && (idHit || (tenantTop?.score ?? 0) >= CERTAIN_SCORE);
  const ambiguousTenant = suggestion.ambiguous || ((tenantTop?.score ?? 0) >= 30 && (tenantSecond?.score ?? 0) >= 25);

  if (certainTenant && suggestion.refs.tenant_id) {
    return {
      certain: true,
      headlineHe: `שוכר מזוהה: ${suggestion.refs.tenant_label ?? 'רשומה קיימת'}`,
      explanationHe: tenantTop?.reasonHe ?? suggestion.reasonHe ?? '',
      suppressCreateTenant: true,
      suppressCreateUnit: Boolean(suggestion.refs.unit_id),
      showCandidatePicker: false,
      topScore: tenantTop?.score ?? CERTAIN_SCORE,
    };
  }

  if (ambiguousTenant && suggestion.tenantCandidates?.length) {
    return {
      certain: false,
      headlineHe: 'נמצאו כמה שוכרים אפשריים — בחרו התאמה אחת',
      explanationHe: suggestion.tenantCandidates
        .slice(0, 3)
        .map((c) => `${c.label} (${c.reasonHe})`)
        .join(' · '),
      suppressCreateTenant: true,
      suppressCreateUnit: false,
      showCandidatePicker: true,
      topScore: tenantTop?.score ?? null,
    };
  }

  if (suggestion.createTenantProposed) {
    return {
      certain: false,
      headlineHe: 'לא נמצא שוכר תואם במערכת',
      explanationHe: 'אין מזהה חד-משמעי תואם. ניתן ליצור שוכר חדש רק לאחר אימות.',
      suppressCreateTenant: false,
      suppressCreateUnit: false,
      showCandidatePicker: false,
      topScore: null,
    };
  }

  return {
    certain: Boolean(suggestion.refs.property_id && suggestion.refs.unit_id),
    headlineHe: suggestion.refs.property_label
      ? `נכס: ${suggestion.refs.property_label}${suggestion.refs.unit_label ? ` · ${suggestion.refs.unit_label}` : ''}`
      : 'נדרש שיוך נכס ויחידה',
    explanationHe: suggestion.reasonHe ?? '',
    suppressCreateTenant: Boolean(suggestion.refs.tenant_id),
    suppressCreateUnit: Boolean(suggestion.refs.unit_id),
    showCandidatePicker: false,
    topScore: tenantTop?.score ?? null,
  };
}

/** For tests: mirror catalog identifier auto-pick. */
export function tenantMatchIsDefinite(
  ranked: Parameters<typeof identifierTenantHit>[0],
): boolean {
  return Boolean(identifierTenantHit(ranked));
}