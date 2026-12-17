import { describe, expect, it } from 'vitest';
import { canViewAdminPropertyDrilldown, resolveAdminPropertyAccess } from './adminPropertyAccess';

const property = { id: 'p1', broker_id: 'broker-1', owner_id: 'owner-1' };

describe('resolveAdminPropertyAccess', () => {
  it('platform admin gets inspect without business workspace', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'admin-1',
      actorRole: 'admin',
      property,
      sharedPermission: null,
    });
    expect(access.canPlatformInspect).toBe(true);
    expect(access.canOpenBusinessWorkspace).toBe(false);
    expect(access.viewMode).toBe('platform_inspect');
  });

  it('broker owner of property may open business workspace', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'broker-1',
      actorRole: 'broker',
      property,
      sharedPermission: null,
    });
    expect(access.canOpenBusinessWorkspace).toBe(true);
    expect(access.businessPermission).toBe('admin');
  });

  it('admin with edit share may open business workspace', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'admin-2',
      actorRole: 'admin',
      property,
      sharedPermission: 'edit',
    });
    expect(access.canOpenBusinessWorkspace).toBe(true);
    expect(access.viewMode).toBe('business_delegate');
  });

  it('platform admin cannot view finance ledger without business permission', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'admin-1',
      actorRole: 'admin',
      property,
      sharedPermission: null,
    });
    expect(access.canViewFinanceLedger).toBe(false);
    expect(access.canOpenBusinessWorkspace).toBe(false);
  });

  it('view-only share does not grant business workspace', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'partner-1',
      actorRole: 'partner',
      property,
      sharedPermission: 'view',
    });
    expect(access.canOpenBusinessWorkspace).toBe(false);
    expect(canViewAdminPropertyDrilldown(access)).toBe(true);
  });

  it('unrelated buyer cannot open admin drill-down', () => {
    const access = resolveAdminPropertyAccess({
      actorId: 'buyer-9',
      actorRole: 'buyer',
      property,
      sharedPermission: null,
    });
    expect(canViewAdminPropertyDrilldown(access)).toBe(false);
  });
});