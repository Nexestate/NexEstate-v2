import { describe, expect, it } from 'vitest';
import { validateMarketingVideoFile, MARKETING_VIDEO_MAX_BYTES } from './marketingVideoRules';

describe('validateMarketingVideoFile', () => {
  it('accepts mp4 within size limit', () => {
    const f = new File([new Uint8Array(2000)], 'clip.mp4', { type: 'video/mp4' });
    expect(validateMarketingVideoFile(f)).toBeNull();
  });

  it('rejects oversize file', () => {
    const f = new File([new Uint8Array(100)], 'big.mp4', { type: 'video/mp4' });
    Object.defineProperty(f, 'size', { value: MARKETING_VIDEO_MAX_BYTES + 1 });
    expect(validateMarketingVideoFile(f)).toMatch(/גדול מדי/);
  });

  it('rejects unsupported mime', () => {
    const f = new File([new Uint8Array(2000)], 'x.avi', { type: 'video/x-msvideo' });
    expect(validateMarketingVideoFile(f)).toMatch(/לא נתמך/);
  });
});