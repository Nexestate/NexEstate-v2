import { describe, expect, it } from 'vitest';
import { measurablePercent, stageLabelHe } from './extractProgress';

describe('extractProgress', () => {
  it('returns a real percent from completed pages', () => {
    expect(measurablePercent(3, 6, 35, 60)).toBe(65);
  });

  it('returns null when total pages are unknown', () => {
    expect(measurablePercent(1, 0, 0, 100)).toBeNull();
  });

  it('labels OCR as a Hebrew processing stage', () => {
    expect(stageLabelHe('ocr')).toContain('סריקה');
  });
});
