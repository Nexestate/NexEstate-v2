import { describe, expect, it } from 'vitest';
import { ASPECT_DIMENSIONS } from './types';

describe('videoStudio aspects', () => {
  it('exposes expected pixel sizes for export', () => {
    expect(ASPECT_DIMENSIONS['9:16'].height).toBeGreaterThan(ASPECT_DIMENSIONS['9:16'].width);
    expect(ASPECT_DIMENSIONS['16:9'].width).toBeGreaterThan(ASPECT_DIMENSIONS['16:9'].height);
    expect(ASPECT_DIMENSIONS['1:1'].width).toBe(ASPECT_DIMENSIONS['1:1'].height);
  });
});