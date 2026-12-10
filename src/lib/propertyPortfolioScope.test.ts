import { describe, expect, it } from 'vitest';
import { isManagedPortfolioProperty, isMarketingStandaloneProperty, marketingStandaloneMeta } from './propertyPortfolioScope';

describe('propertyPortfolioScope', () => {
  it('marks marketing wizard rows as standalone', () => {
    const meta = marketingStandaloneMeta();
    expect(isMarketingStandaloneProperty({ managed_meta: meta })).toBe(true);
    expect(isManagedPortfolioProperty({ managed_meta: meta })).toBe(false);
  });
});