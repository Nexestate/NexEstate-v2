import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

describe('isLeaseRenewalWriteEnabled', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is disabled in production builds unless explicitly opted in', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', '');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(false);
  });

  it('does not enable on truthy env values other than literal true', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', '1');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(false);
  });

  it('enables only when VITE_ENABLE_LEASE_RENEWAL is exactly true', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_ENABLE_LEASE_RENEWAL', 'true');
    const { isLeaseRenewalWriteEnabled } = await import('./leaseRenewalWrite');
    expect(isLeaseRenewalWriteEnabled()).toBe(true);
  });
});

describe('isRenewLeaseRpcEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is true only when VITE_USE_RENEW_LEASE_RPC is true', async () => {
    vi.stubEnv('VITE_USE_RENEW_LEASE_RPC', 'true');
    const { isRenewLeaseRpcEnabled } = await import('./leaseRenewalWrite');
    expect(isRenewLeaseRpcEnabled()).toBe(true);
  });
});