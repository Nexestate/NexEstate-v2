/** Server trigger also blocks status=active until bidding infra is certified for production. */
export const LIVE_AUCTION_BIDDING_ENABLED = false;

export function auctionPublishStatus(publish: boolean): 'draft' | 'scheduled' {
  if (!publish) return 'draft';
  return 'scheduled';
}

export function liveAuctionActivationBlocked(): boolean {
  return !LIVE_AUCTION_BIDDING_ENABLED;
}