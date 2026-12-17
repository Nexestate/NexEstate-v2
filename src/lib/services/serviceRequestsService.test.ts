import { describe, expect, it } from 'vitest';
import { mapServiceRequestRow, serviceRequestTitle } from './serviceRequestsService';

describe('serviceRequestsService', () => {
  it('derives title from notes', () => {
    expect(serviceRequestTitle('')).toBe('קריאת שירות');
    expect(serviceRequestTitle('דליפה במטבח\nפרטים')).toBe('דליפה במטבח');
  });

  it('maps row to maintenance display', () => {
    const display = mapServiceRequestRow(
      {
        id: 'sr-1',
        property_id: 'p-1',
        unit_id: null,
        tenant_id: 't-1',
        status: 'open',
        assignee: null,
        vendor_id: null,
        notes: 'בדיקת מזגן',
        cost: null,
        created_by: 'u-1',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      { unitLabel: 'דירה 4', vendorName: 'ספק' },
    );
    expect(display.title).toBe('בדיקת מזגן');
    expect(display.source).toBe('live');
    const devDisplay = mapServiceRequestRow(
      {
        id: 'sr-2',
        property_id: 'p-1',
        unit_id: null,
        tenant_id: 't-1',
        status: 'open',
        assignee: null,
        vendor_id: null,
        notes: 'דליפה',
        cost: null,
        created_by: 'u-1',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      { unitLabel: 'דירה 1' },
      'dev',
    );
    expect(devDisplay.source).toBe('dev');
    expect(display.unitLabel).toBe('דירה 4');
  });
});