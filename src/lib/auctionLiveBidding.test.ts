import { describe, expect, it } from 'vitest';
import { auctionPublishStatus, liveAuctionActivationBlocked } from './auctionLiveBidding';

describe('auctionLiveBidding', () => {
  it('maps publish to scheduled not active', () => {
    expect(auctionPublishStatus(false)).toBe('draft');
    expect(auctionPublishStatus(true)).toBe('scheduled');
  });

  it('blocks live activation in QA', () => {
    expect(liveAuctionActivationBlocked()).toBe(true);
  });
});