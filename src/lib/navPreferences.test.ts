import { describe, expect, it } from 'vitest';
import {
  applyAllowedPaths,
  defaultNavPreferences,
  moveInList,
  orderByPreference,
  shiftInList,
  parseNavPreferences,
  togglePinned,
} from './navPreferences';

describe('navPreferences', () => {
  it('pins and unpins without changing unrelated prefs', () => {
    const pinned = togglePinned(defaultNavPreferences(), '/broker/leases');
    expect(pinned.pinned).toEqual(['/broker/leases']);
    expect(togglePinned(pinned, '/broker/leases').pinned).toEqual([]);
  });

  it('drops previously pinned items the user can no longer see', () => {
    const prefs = parseNavPreferences({
      pinned: ['/broker/leases', '/admin/users'],
      itemOrder: { ראשי: ['/broker', '/admin/users'] },
    });
    const next = applyAllowedPaths(prefs, new Set(['/broker', '/broker/leases']));
    expect(next.pinned).toEqual(['/broker/leases']);
    expect(next.itemOrder['ראשי']).toEqual(['/broker']);
  });

  it('reorders items and keeps unknown items after preferred ones', () => {
    const items = [{ to: '/a' }, { to: '/b' }, { to: '/c' }];
    expect(orderByPreference(items, ['/c', '/a']).map((i) => i.to)).toEqual(['/c', '/a', '/b']);
    expect(moveInList(['/a', '/b', '/c'], '/c', '/a')).toEqual(['/c', '/a', '/b']);
    expect(shiftInList(['/a', '/b', '/c'], '/b', -1)).toEqual(['/b', '/a', '/c']);
  });
});
