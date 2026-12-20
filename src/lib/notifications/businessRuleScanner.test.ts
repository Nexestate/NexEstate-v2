import { describe, expect, it } from 'vitest';
import { dedupeBusinessAlerts, scanLeaseBusinessAlerts } from './businessRuleScanner';

describe('scanLeaseBusinessAlerts', () => {
  it('emits lease end within lead window', () => {
    const hits = scanLeaseBusinessAlerts(
      [{ id: 'l1', end_date: '2026-12-25' }],
      { leadDays: 30, today: '2026-12-20' },
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('lease_end');
  });

  it('dedupes identical keys', () => {
    const hits = scanLeaseBusinessAlerts(
      [{ id: 'l1', end_date: '2026-12-25' }],
      { leadDays: 30, today: '2026-12-20' },
    );
    expect(dedupeBusinessAlerts([...hits, ...hits])).toHaveLength(1);
  });
});