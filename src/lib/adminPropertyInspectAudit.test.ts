import { beforeEach, describe, expect, it } from 'vitest';
import {
  isServerPropertyInspectAuditRow,
  listAdminPropertyInspectSessionAudit,
  recordAdminPropertyInspectSession,
} from './adminPropertyInspectAudit';

describe('adminPropertyInspectAudit session', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('records and lists session inspect entries for a property', () => {
    recordAdminPropertyInspectSession({
      propertyId: 'prop-1',
      propertyTitle: 'בדיקה',
      viewMode: 'platform_inspect',
      actorId: 'admin-1',
    });
    expect(listAdminPropertyInspectSessionAudit('prop-1')).toHaveLength(1);
  });
});

describe('isServerPropertyInspectAuditRow', () => {
  it('matches property inspect rows by target_id', () => {
    expect(
      isServerPropertyInspectAuditRow(
        {
          id: '1',
          action_id: 'a',
          actor_id: 'admin',
          target_id: 'prop-9',
          action_type: 'admin_property_inspect',
          previous_value: {},
          new_value: {},
          reason: null,
          result: 'success',
          created_at: '2026-01-01T00:00:00Z',
        },
        'prop-9',
      ),
    ).toBe(true);
  });
});