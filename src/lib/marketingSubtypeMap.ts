import type { PropertyKind } from '../types';
import type { MarketingPropertySubtype } from './marketingListingAttributes';

/** Maps marketing subtype → coarse DB enum (backward compatible). */
export function marketingSubtypeToPropertyKind(subtype: MarketingPropertySubtype): PropertyKind {
  switch (subtype) {
    case 'apartment':
    case 'garden_apartment':
    case 'penthouse':
    case 'duplex':
    case 'detached_house':
    case 'cottage':
    case 'housing_unit':
    case 'studio':
      return subtype === 'detached_house' || subtype === 'cottage' ? 'house' : 'apartment';
    case 'office':
    case 'office_tower':
      return 'office';
    case 'store':
    case 'clinic':
    case 'commercial_space':
      return 'commercial';
    case 'industrial':
    case 'logistics':
      return 'industrial';
    case 'warehouse':
      return 'warehouse';
    case 'plot':
      return 'land';
    case 'income_property':
      return 'mixed_use';
    default:
      return 'other';
  }
}