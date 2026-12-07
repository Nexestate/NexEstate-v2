import { describe, expect, it } from 'vitest';
import { isPropertySubNavActive, propertySubNavUrl } from './propertyNav';

describe('property workspace URLs', () => {
  it('keeps operational lists on property workspace routes', () => {
    expect(propertySubNavUrl('tenants', 'p1')).toBe('/broker/properties/p1?tab=tenants');
    expect(propertySubNavUrl('leases', 'p1')).toBe('/broker/properties/p1?tab=leases');
    expect(propertySubNavUrl('units', 'p1')).toBe('/broker/properties/p1?tab=units');
    expect(propertySubNavUrl('payments', 'p1')).toBe('/broker/properties/p1?tab=payments');
    expect(propertySubNavUrl('documents', 'p1')).toBe('/broker/properties/p1?tab=documents');
    expect(propertySubNavUrl('maintenance', 'p1')).toBe('/broker/properties/p1?tab=maintenance');
  });

  it('marks property overview tab active without query', () => {
    expect(isPropertySubNavActive('/broker/properties/p1', '', '/broker/properties/p1')).toBe(true);
  });

  it('units tab active on property workspace', () => {
    expect(
      isPropertySubNavActive('/broker/properties/p1', '?tab=units', '/broker/properties/p1?tab=units'),
    ).toBe(true);
    expect(
      isPropertySubNavActive('/broker/units', '?property=p1', '/broker/properties/p1?tab=units'),
    ).toBe(false);
  });

  it('leases tab active state', () => {
    expect(
      isPropertySubNavActive('/broker/properties/p1', '?tab=leases', '/broker/properties/p1?tab=leases'),
    ).toBe(true);
    expect(
      isPropertySubNavActive('/broker/properties/p1', '?tab=tenants', '/broker/properties/p1?tab=leases'),
    ).toBe(false);
  });

  it('overview is not active when tenants tab is selected', () => {
    expect(
      isPropertySubNavActive('/broker/properties/p1', '?tab=tenants', '/broker/properties/p1'),
    ).toBe(false);
    expect(
      isPropertySubNavActive(
        '/broker/properties/p1',
        '?tab=tenants',
        '/broker/properties/p1?tab=tenants',
      ),
    ).toBe(true);
  });

  it('marks list routes active only for the same property', () => {
    expect(
      isPropertySubNavActive('/broker/units', '?property=p1', '/broker/units?property=p1'),
    ).toBe(true);
    expect(
      isPropertySubNavActive('/broker/units', '?property=p2', '/broker/units?property=p1'),
    ).toBe(false);
    expect(
      isPropertySubNavActive('/broker/properties/p1', '', '/broker/units?property=p1'),
    ).toBe(false);
  });
});
