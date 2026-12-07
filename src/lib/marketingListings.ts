import type { PropertyStatus } from '../types';
import type { PropertyWithUnits } from '../types/domain';

const MARKETING_STATUSES: PropertyStatus[] = ['for_sale', 'for_rent'];

/** UI proxy for an active marketing listing until `marketing_listings` table exists. */
export function isMarketingListingStatus(status: string): boolean {
  return MARKETING_STATUSES.includes(status as PropertyStatus);
}

export function filterMarketingListings(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter((p) => isMarketingListingStatus(p.status));
}

export function filterManagedOnlyNotListed(properties: PropertyWithUnits[]): PropertyWithUnits[] {
  return properties.filter((p) => !isMarketingListingStatus(p.status));
}