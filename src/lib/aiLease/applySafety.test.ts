import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  applyBlockedReasonHe,
  canPreviewApplyToLease,
  isDemoCatalogLeaseId,
} from './applySafety';

describe('applySafety', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('allows local preview for matched leases without persisting', () => {
    expect(isDemoCatalogLeaseId('lease-demo-1')).toBe(true);
    expect(canPreviewApplyToLease('lease-demo-1')).toBe(true);
    expect(canPreviewApplyToLease('lease-real-99')).toBe(true);
    expect(canPreviewApplyToLease(null)).toBe(false);
  });

  it('explains that existing leases are not written', () => {
    expect(applyBlockedReasonHe('lease-real-99')).toContain('החוזים הקיימים');
  });
});