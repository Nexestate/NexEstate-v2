import type { PropertyStatus, PropertyVisibility } from '../types';
import type { PropertyWithUnits } from '../types/domain';

const MARKETING_STATUSES: PropertyStatus[] = ['for_sale', 'for_rent'];

/** Visibility values that mean the broker explicitly exposed the asset for marketing. */
const MARKETING_VISIBILITIES: PropertyVisibility[] = ['public', 'off_market'];

export function isMarketingListingStatus(status: string): boolean {
  return MARKETING_STATUSES.includes(status as PropertyStatus);
}

/**
 * Until `marketing_listings` exists: a listing appears in שיווק only when
 * status is sale/rent **and** visibility is not private (explicit publish intent).
 */
export function hasExplicitMarketingIntent(
  property: Pick<PropertyWithUnits, 'status' | 'visibility'>,
): boolean {
  if (!isMarketingListingStatus(property.status)) return false;
  const visibility = (property.visibility ?? 'private') as PropertyVisibility;
  return MARKETING_VISIBILITIES.includes(visibility);
}

export function filterMarketingListings(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter(hasExplicitMarketingIntent);
}

/** Managed portfolio includes all accessible properties; this subset has no active marketing intent. */
export function filterWithoutMarketingIntent(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter((p) => !hasExplicitMarketingIntent(p));
}