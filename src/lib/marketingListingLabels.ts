import type { MarketingListingLifecycle } from './marketingListingsSchema';

export const MARKETING_LISTING_LIFECYCLE_LABELS: Record<MarketingListingLifecycle, string> = {
  draft: 'טיוטה',
  ready: 'מוכן לפרסום',
  published: 'מפורסם',
  paused: 'מושהה',
  removed: 'הוסר',
  sold: 'נמכר',
  rented: 'הושכר',
};