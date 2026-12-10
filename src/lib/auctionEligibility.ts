import { hasExplicitMarketingIntent } from './marketingListings';
import type { PropertyWithUnits } from '../types/domain';

/** נכס שמותר לשייך למכרז פומבי — מודעה מפורסמת ונראות ציבורית/מכרז. */
export function isPropertyEligibleForAuction(
  property: Pick<PropertyWithUnits, 'id' | 'broker_id' | 'status' | 'featured' | 'visibility'>,
  brokerId: string,
): boolean {
  if (property.broker_id !== brokerId) return false;
  if (!hasExplicitMarketingIntent(property)) return false;
  return property.visibility === 'public' || property.visibility === 'auction';
}

export function filterAuctionEligibleProperties(
  properties: PropertyWithUnits[],
  brokerId: string,
): PropertyWithUnits[] {
  return properties.filter((p) => isPropertyEligibleForAuction(p, brokerId));
}