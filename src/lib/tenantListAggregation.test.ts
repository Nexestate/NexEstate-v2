import { describe, expect, it } from 'vitest';
import type { Tenant } from '../types/domain';
import { countTenantsForProperty, tenantMatchesProperty } from './tenantListAggregation';

function tenant(id: string, propertyId?: string, propertyIds?: string[]): Tenant {
  return {
    id,
    full_name: id,
    status: 'active',
    property_id: propertyId,
    property_ids: propertyIds,
  };
}

describe('tenantListAggregation', () => {
  it('counts one tenant across multiple properties once globally', () => {
    const list = [tenant('a', 'p1', ['p1', 'p2'])];
    expect(countTenantsForProperty(list)).toBe(1);
  });

  it('includes multi-property tenant in each property scope', () => {
    const list = [tenant('a', 'p1', ['p1', 'p2']), tenant('b', 'p2', ['p2'])];
    expect(countTenantsForProperty(list, 'p1')).toBe(1);
    expect(countTenantsForProperty(list, 'p2')).toBe(2);
  });

  it('keeps two different tenants with the same name separate', () => {
    const list = [
      { ...tenant('id-1', 'p1'), full_name: 'ישראל ישראלי' },
      { ...tenant('id-2', 'p1'), full_name: 'ישראל ישראלי' },
    ];
    expect(countTenantsForProperty(list, 'p1')).toBe(2);
    expect(tenantMatchesProperty(list[0], 'p1')).toBe(true);
    expect(tenantMatchesProperty(list[1], 'p1')).toBe(true);
  });
});