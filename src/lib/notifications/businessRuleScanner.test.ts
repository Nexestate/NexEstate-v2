import { describe, expect, it } from 'vitest';
import {
  dedupeBusinessAlerts,
  scanAllBusinessAlerts,
  scanFutureLeases,
  scanLeaseBusinessAlerts,
  scanOverduePayments,
  scanServiceRequestsOverdue,
} from './businessRuleScanner';

describe('scanLeaseBusinessAlerts', () => {
  it('emits lease end within lead window', () => {
    const hits = scanLeaseBusinessAlerts(
      [{ id: 'l1', end_date: '2026-12-25' }],
      { leadDays: 30, today: '2026-12-20' },
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('lease_end');
  });

});

describe('scanOverduePayments', () => {
  it('flags overdue payments', () => {
    const hits = scanOverduePayments(
      [{ id: 'p1', lease_id: 'l1', due_date: '2020-01-01', status: 'pending' }],
      { today: '2026-01-01', leadDays: 30 },
    );
    expect(hits[0].kind).toBe('payment_overdue');
  });
});

describe('scanAllBusinessAlerts', () => {
  it('merges lease and payment scans', () => {
    const hits = scanAllBusinessAlerts({
      leases: [{ id: 'l1', end_date: '2026-12-25' }],
      payments: [{ id: 'p1', lease_id: 'l1', due_date: '2020-01-01', status: 'pending' }],
      tasks: [],
      prefs: { leadDays: 30, today: '2026-12-20' },
    });
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });

  it('dedupes identical keys', () => {
    const hits = scanLeaseBusinessAlerts(
      [{ id: 'l1', end_date: '2026-12-25' }],
      { leadDays: 30, today: '2026-12-20' },
    );
    expect(dedupeBusinessAlerts([...hits, ...hits])).toHaveLength(1);
  });
});

describe('scanFutureLeases', () => {
  it('flags inactive future leases inside the lead window', () => {
    const hits = scanFutureLeases(
      [{ id: 'f1', end_date: '2027-12-01', start_date: '2026-12-28', is_active: false }],
      { leadDays: 14, today: '2026-12-20' },
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('future_lease');
  });
});

describe('scanServiceRequestsOverdue', () => {
  it('flags overdue open service requests', () => {
    const hits = scanServiceRequestsOverdue(
      [{ id: 's1', property_id: 'p1', due_date: '2026-12-01', status: 'open', title: 'דליפה' }],
      { leadDays: 7, today: '2026-12-20' },
    );
    expect(hits[0].kind).toBe('maintenance_due');
  });
});