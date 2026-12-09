import { isMarketingListingStatus } from './marketingListings';
import { isPubliclySearchableListing } from './marketingGuard';

/**
 * Public buyer search / listing cards (frontend filter).
 * Intentional listings: publish flow sets `featured=true` + `visibility` public|auction.
 *
 * Legacy rows with `visibility=public` only (no featured) are excluded from search
 * until republished or a one-time data fix — see docs/P0_MARKETING_AUDIT_DEC2026.md.
 * Auction catalog uses `auctions` table; off-market / shares use separate flows.
 */
export function rowMatchesPublicPropertySearch(row: {
  featured?: boolean | null;
  visibility?: string | null;
  status?: string | null;
}): boolean {
  if (!isPubliclySearchableListing(row)) return false;
  return isMarketingListingStatus(String(row.status ?? ''));
}

/** Fields touched when removing marketing exposure via UI — not operational data. */
export const MARKETING_UNPUBLISH_PATCH_KEYS = ['featured', 'visibility'] as const;