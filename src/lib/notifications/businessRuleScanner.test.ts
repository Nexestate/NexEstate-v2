import { describe, expect, it } from 'vitest';
import {
  dedupeBusinessAlerts,
  scanAllBusinessAlerts,
  scanLeaseBusinessAlerts,
  scanOverduePayments,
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