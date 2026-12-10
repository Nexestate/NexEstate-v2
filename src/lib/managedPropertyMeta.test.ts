import { describe, expect, it } from 'vitest';
import { embedManagedMeta, parseManagedMeta, resolveManagedMeta, stripManagedMeta } from './managedPropertyMeta';

describe('managedPropertyMeta', () => {
  it('round-trips meta in description', () => {
    const base = 'תיאור נכס';
    const embedded = embedManagedMeta(base, {
      marketingStatus: 'none',
      managementStatus: 'active',
      operationalStatus: 'operating',
      expectedMonthlyRent: 5000,
    });
    expect(stripManagedMeta(embedded)).toBe(base);
    expect(parseManagedMeta(embedded)?.expectedMonthlyRent).toBe(5000);
  });

  it('prefers managed_meta column over legacy embed', () => {
    const legacy = embedManagedMeta('x', { marketingStatus: 'none', managementStatus: 'inactive', operationalStatus: 'operating' });
    const resolved = resolveManagedMeta(legacy, {
      marketingStatus: 'planned',
      managementStatus: 'active',
      operationalStatus: 'operating',
    });
    expect(resolved?.managementStatus).toBe('active');
    expect(resolved?.marketingStatus).toBe('planned');
  });
});