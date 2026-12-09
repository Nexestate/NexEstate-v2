import { describe, expect, it } from 'vitest';
import { isBrokerGlobalNavActive, isInsidePropertyWorkspace } from './brokerGlobalNav';

describe('brokerGlobalNav', () => {
  it('detects property workspace path', () => {
    expect(isInsidePropertyWorkspace('/broker/properties/p1')).toBe(true);
    expect(isInsidePropertyWorkspace('/broker/properties/p1?tab=units')).toBe(true);
    expect(isInsidePropertyWorkspace('/broker/units')).toBe(false);
  });

  it('does not highlight global tenants inside property workspace', () => {
    expect(
      isBrokerGlobalNavActive('/broker/tenants', '/broker/properties/p1', '?tab=tenants'),
    ).toBe(false);
  });

  it('highlights global tenants on tenants page', () => {
    expect(isBrokerGlobalNavActive('/broker/tenants', '/broker/tenants', '')).toBe(true);
  });

  it('properties list active only on list route', () => {
    expect(isBrokerGlobalNavActive('/broker/properties', '/broker/properties', '')).toBe(true);
    expect(isBrokerGlobalNavActive('/broker/properties', '/broker/properties/p1', '')).toBe(false);
  });
});