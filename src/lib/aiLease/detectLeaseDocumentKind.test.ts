import { describe, expect, it } from 'vitest';
import { SYNTHETIC_ANNEX_RENT_CHANGE, SYNTHETIC_RESIDENTIAL_HEBREW } from './fixtures/syntheticLeaseMatrix';
import { detectLeaseDocumentKind } from './detectLeaseDocumentKind';

describe('detectLeaseDocumentKind', () => {
  it('separates a lease, an annex, and an extension', () => {
    expect(detectLeaseDocumentKind(SYNTHETIC_RESIDENTIAL_HEBREW)).toBe('lease');
    expect(detectLeaseDocumentKind(SYNTHETIC_ANNEX_RENT_CHANGE)).toBe('annex');
    expect(detectLeaseDocumentKind('הסכם הארכת שכירות\nתקופת ההארכה: 12 חודשים')).toBe('extension');
  });
});
