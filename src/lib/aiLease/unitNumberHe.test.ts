import { describe, expect, it } from 'vitest';
import { isPlausibleUnitNumber, sanitizeExtractedUnitNumber } from './unitNumberHe';

describe('unitNumberHe', () => {
  it('rejects standalone OCR noise like AS', () => {
    expect(isPlausibleUnitNumber('AS')).toBe(false);
    expect(sanitizeExtractedUnitNumber('AS')).toBeNull();
  });

  it('accepts typical office unit ids', () => {
    expect(isPlausibleUnitNumber('4')).toBe(true);
    expect(isPlausibleUnitNumber('12A')).toBe(true);
    expect(sanitizeExtractedUnitNumber(' 7 ')).toBe('7');
    expect(sanitizeExtractedUnitNumber('70')).toBeNull();
  });
});