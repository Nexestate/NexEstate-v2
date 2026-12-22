import { describe, expect, it, beforeEach } from 'vitest';
import { readAdminTechLog, recordAdminTechEvent } from './adminTechLog';

describe('adminTechLog', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('stores code and route without a free-text payload', () => {
    recordAdminTechEvent('UI_BOUNDARY', '/broker');
    const rows = readAdminTechLog();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.code).toBe('UI_BOUNDARY');
    expect(rows[0]?.route).toBe('/broker');
    expect(JSON.stringify(rows[0])).not.toMatch(/password|token|email/i);
  });
});
