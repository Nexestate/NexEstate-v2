import { describe, expect, it } from 'vitest';
import { prepareTenantsForUnitPicker } from './tenantPicker';
import type { Tenant } from '../types/domain';

const t = (over: Partial<Tenant> & Pick<Tenant, 'id' | 'full_name'>): Tenant =>
  ({
    status: 'active',
    ...over,
  }) as Tenant;

describe('prepareTenantsForUnitPicker', () => {
  it('collapses duplicate names with same phone to one entry', () => {
    const out = prepareTenantsForUnitPicker([
      t({ id: '1', full_name: 'איגור', phone: '050' }),
      t({ id: '2', full_name: 'איגור', phone: '050' }),
      t({ id: '3', full_name: 'דנה', phone: '051' }),
    ]);
    expect(out).toHaveLength(2);
    expect(out.map((x) => x.id).sort()).toEqual(['1', '3']);
  });
});
