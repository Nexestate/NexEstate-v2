import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAdminPropertyDrilldown } from './adminPropertyDrilldownService';
import { ServiceError } from './serviceHelpers';

vi.mock('./serviceHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./serviceHelpers')>();
  return { ...actual, isDemoMode: () => true };
});

describe('loadAdminPropertyDrilldown (demo)', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('loads demo property for privileged admin', async () => {
    const result = await loadAdminPropertyDrilldown('prop-1', { id: 'admin-demo', role: 'admin' });
    expect(result?.property.id).toBe('prop-1');
    expect(result?.access.canPlatformInspect).toBe(true);
    expect(result?.loadWarnings).toEqual([]);
  });

  it('denies unrelated buyer', async () => {
    await expect(
      loadAdminPropertyDrilldown('prop-1', { id: 'stranger', role: 'buyer' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});