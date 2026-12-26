import type { FieldReviewState } from './leaseImportReviewGate';

/** Review keys invalidated when a related field is edited by the user. */
const INVALIDATION_GRAPH: Record<string, readonly string[]> = {
  start_date: ['end_date', 'signature_date'],
  end_date: ['start_date'],
  monthly_rent: ['annual_rent', 'rent_per_sqm', 'rent_area_sqm', 'include_vat', 'vat_display'],
  annual_rent: ['monthly_rent', 'rent_per_sqm'],
  rent_per_sqm: ['monthly_rent', 'annual_rent', 'rent_area_sqm'],
  net_area_sqm: ['gross_area_sqm', 'shared_area_sqm', 'rent_area_sqm', 'shared_area_percent'],
  gross_area_sqm: ['net_area_sqm', 'shared_area_sqm', 'rent_area_sqm', 'shared_area_percent'],
  shared_area_sqm: ['gross_area_sqm', 'net_area_sqm', 'rent_area_sqm'],
  shared_area_percent: ['shared_area_sqm', 'gross_area_sqm'],
  rent_area_sqm: ['monthly_rent', 'rent_per_sqm'],
  vat_display: ['include_vat', 'monthly_rent_includes_vat', 'vat_rate'],
  'tenant.company_number': ['tenant.id_number', 'tenant.display_name'],
  'tenant.id_number': ['tenant.company_number', 'tenant.display_name'],
  'tenant.display_name': ['tenant.company_name'],
  unit_number: ['match.unit_id'],
};

/**
 * After a manual edit, drop confirmations on the edited field and dependents so the user is never
 * stuck with a stale approval that no longer matches the displayed value.
 */
export function fieldReviewAfterFieldEdit(
  prev: FieldReviewState | undefined,
  editedKey: string,
): FieldReviewState {
  const keys = new Set<string>([editedKey, ...(INVALIDATION_GRAPH[editedKey] ?? [])]);
  const next = { ...(prev ?? {}) };
  for (const k of keys) {
    delete next[k];
  }
  return next;
}