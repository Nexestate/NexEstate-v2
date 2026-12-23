import { describe, expect, it } from 'vitest';
import { leaseFileRestoreLabelHe, shouldRestoreLeaseFileFromServer } from './restoreLeaseImportFile';

describe('shouldRestoreLeaseFileFromServer', () => {
  it('requires a saved storage path so refresh reads the private bucket', () => {
    expect(shouldRestoreLeaseFileFromServer({ storageStatus: 'saved', storagePath: 'u/imports/q/original.pdf' })).toBe(true);
    expect(shouldRestoreLeaseFileFromServer({ storageStatus: 'local_only', storagePath: 'u/imports/q/original.pdf' })).toBe(false);
    expect(shouldRestoreLeaseFileFromServer({ storageStatus: 'saved' })).toBe(false);
  });

  it('labels server restore separately from a device cache', () => {
    expect(leaseFileRestoreLabelHe('server')).toMatch(/שרת/);
    expect(leaseFileRestoreLabelHe('device')).toMatch(/מכשיר/);
  });
});
