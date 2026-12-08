import type { PropertyStatus } from '../types';
import type { PropertyWithUnits } from '../types/domain';

const MARKETING_STATUSES: PropertyStatus[] = ['for_sale', 'for_rent'];

export function isMarketingListingStatus(status: string): boolean {
  return MARKETING_STATUSES.includes(status as PropertyStatus);
}

/**
 * Explicit marketing intent until `marketing_listings` exists:
 * user must publish via PropertyMarketingCard (`featured: true`) with sale/rent status.
 * We do **not** infer intent from `visibility` alone (legacy public rows stay out of שיווק).
 */
export function hasExplicitMarketingIntent(
  property: Pick<PropertyWithUnits, 'status' | 'featured'>,
): boolean {
  return Boolean(property.featured) && isMarketingListingStatus(property.status);
}

export function filterMarketingListings(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter(hasExplicitMarketingIntent);
}

export function filterWithoutMarketingIntent(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter((p) => !hasExplicitMarketingIntent(p));
}