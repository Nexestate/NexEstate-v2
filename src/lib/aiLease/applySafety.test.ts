import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  applyBlockedReasonHe,
  canPreviewApplyToLease,
  isDemoCatalogLeaseId,
} from './applySafety';

describe('applySafety', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('limits preview to demo catalog lease ids', () => {
    expect(isDemoCatalogLeaseId('lease-demo-1')).toBe(true);
    expect(canPreviewApplyToLease('lease-demo-1')).toBe(true);
    expect(canPreviewApplyToLease('lease-real-99')).toBe(false);
  });

  it('explains blocked apply for non-demo leases', () => {
    expect(applyBlockedReasonHe('lease-real-99')).toContain('Production');
  });
});