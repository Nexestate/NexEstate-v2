import { describe, expect, it, beforeEach } from 'vitest';
import {
  applyIsolatedLeaseDiffs,
  clearIsolatedApplyForTests,
  loadIsolatedApplyRecord,
  restoreIsolatedLeaseVersion,
} from './isolatedApplyStore';
import type { AiLeaseFieldDiff } from './types';

const lease = {
  id: 'lease-real-29',
  start_date: '2025-01-01',
  end_date: '2026-12-31',
  monthly_rent: 8000,
  deposit: 16000,
};

function approvedDeposit(): AiLeaseFieldDiff {
  return {
    field: 'deposit',
    status: 'proposed_change',
    existingValue: 16000,
    extractedValue: 17000,
    humanApprove: true,
    applyBlocked: false,
  };
}

describe('isolatedApplyStore', () => {
  beforeEach(() => {
    clearIsolatedApplyForTests('user-1');
  });

  it('applies approved diffs to a local overlay without touching other leases', () => {
    const record = applyIsolatedLeaseDiffs({
      userId: 'user-1',
      lease,
      items: [approvedDeposit()],
    });
    expect(record.current.deposit).toBe(17000);
    expect(record.productionSnapshot.deposit).toBe(16000);
    expect(loadIsolatedApplyRecord('user-1', 'lease-real-29')?.versions.length).toBeGreaterThan(1);
  });

  it('restores a previous isolated version', () => {
    applyIsolatedLeaseDiffs({ userId: 'user-1', lease, items: [approvedDeposit()] });
    const restored = restoreIsolatedLeaseVersion({
      userId: 'user-1',
      leaseId: 'lease-real-29',
      versionIndex: 0,
    });
    expect(restored?.current.deposit).toBe(16000);
  });
});
