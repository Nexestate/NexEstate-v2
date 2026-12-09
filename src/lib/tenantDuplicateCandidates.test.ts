import { describe, expect, it } from 'vitest';
import type { Tenant } from '../types/domain';
import { findTenantDuplicateCandidates } from './tenantDuplicateCandidates';

function t(id: string, extra: Partial<Tenant> = {}): Tenant {
  return { id, full_name: id, status: 'active', ...extra };
}

describe('tenantDuplicateCandidates', () => {
  it('does not match on name alone', () => {
    const tenants = [t('a', { full_name: 'ישראל ישראלי' }), t('b', { full_name: 'ישראל ישראלי' })];
    expect(findTenantDuplicateCandidates(tenants, { phone: '0501111111' })).toHaveLength(0);
  });

  it('warns on shared phone but does not imply hard block (two distinct tenants)', () => {
    const tenants = [
      t('a', { full_name: 'דוד כהן', phone: '050-123-4567' }),
      t('b', { full_name: 'שרה כהן', phone: '050-999-9999' }),
    ];
    const hits = findTenantDuplicateCandidates(tenants, { phone: '0501234567' });
    expect(hits).toHaveLength(1);
    expect(hits[0].tenantId).toBe('a');
    expect(hits[0].confidence).toBe('high');
    const spouseLine = findTenantDuplicateCandidates(tenants, { phone: '0501234567', email: 'office@family.test' });
    expect(spouseLine.length).toBeGreaterThanOrEqual(1);
  });

  it('flags same phone as high confidence', () => {
    const tenants = [t('a', { phone: '050-123-4567' }), t('b', { phone: '0509999999' })];
    const hits = findTenantDuplicateCandidates(tenants, { phone: '0501234567' });
    expect(hits).toHaveLength(1);
    expect(hits[0].tenantId).toBe('a');
    expect(hits[0].confidence).toBe('high');
  });

  it('keeps two different tenants with same name separate', () => {
    const tenants = [
      t('id-1', { full_name: 'דוד', phone: '0501111111' }),
      t('id-2', { full_name: 'דוד', phone: '0502222222' }),
    ];
    const hits = findTenantDuplicateCandidates(tenants, { phone: '0502222222' });
    expect(hits).toHaveLength(1);
    expect(hits[0].tenantId).toBe('id-2');
  });
});