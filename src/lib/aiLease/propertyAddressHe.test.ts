import { describe, expect, it } from 'vitest';
import { isImplausibleExtractedAddress, resolveBestPropertyAddress } from './propertyAddressHe';

describe('propertyAddressHe', () => {
  it('flags OCR header garbage as implausible', () => {
    expect(isImplausibleExtractedAddress('בחודש 2, שנת')).toBe(true);
  });

  it('resolves street from embedded building line', () => {
    const r = resolveBestPropertyAddress(
      'שנערך בכרמיאל בחודש 2 בשנת 2021',
      'בחודש 2, שנת',
      'הבנוי ברחוב המתכת 34 בכרמיאל, בקומה 2',
    );
    expect(r.formatted).toContain('המתכת 34');
    expect(r.city).toBe('כרמיאל');
  });
});