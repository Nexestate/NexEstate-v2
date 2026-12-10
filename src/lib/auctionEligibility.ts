import { hasExplicitMarketingIntent } from './marketingListings';
import type { PropertyWithUnits } from '../types/domain';

export type AuctionDealType = 'sale' | 'rent';

type AuctionEligibleProperty = Pick<
  PropertyWithUnits,
  | 'id'
  | 'broker_id'
  | 'status'
  | 'featured'
  | 'visibility'
  | 'auction_sale_consent_at'
  | 'auction_rent_consent_at'
>;

/** מודעה מפורסמת + אישור מפורש למכרז (מכירה / השכרה נפרדים). */
export function isPropertyEligibleForAuction(
  property: AuctionEligibleProperty,
  brokerId: string,
  dealType: AuctionDealType = 'sale',
): boolean {
  if (property.broker_id !== brokerId) return false;
  if (!hasExplicitMarketingIntent(property)) return false;
  if (property.visibility !== 'public' && property.visibility !== 'auction') return false;

  if (dealType === 'sale') {
    return property.status === 'for_sale' && Boolean(property.auction_sale_consent_at);
  }
  return property.status === 'for_rent' && Boolean(property.auction_rent_consent_at);
}

export function filterAuctionEligibleProperties(
  properties: PropertyWithUnits[],
  brokerId: string,
  dealType: AuctionDealType = 'sale',
): PropertyWithUnits[] {
  return properties.filter((p) => isPropertyEligibleForAuction(p, brokerId, dealType));
}