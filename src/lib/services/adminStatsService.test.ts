import { describe, expect, it } from 'vitest';
import { buildWeeklyActivity } from './adminStatsService';

describe('buildWeeklyActivity', () => {
  const now = new Date(2026, 11, 11, 15, 0, 0);

  it('returns 7 local days ending today with zero counts when empty', () => {
    const days = buildWeeklyActivity([], [], now);
    expect(days).toHaveLength(7);
    expect(days[0].date).toBe('2026-12-05');
    expect(days[6].date).toBe('2026-12-11');
    expect(days.every((d) => d.users === 0 && d.properties === 0)).toBe(true);
  });

  it('counts real rows per day and ignores rows outside the window', () => {
    const days = buildWeeklyActivity(
      [
        { created_at: new Date(2026, 11, 11, 9).toISOString() },
        { created_at: new Date(2026, 11, 11, 10).toISOString() },
        { created_at: new Date(2026, 11, 1).toISOString() },
        { created_at: null },
      ],
      [{ created_at: new Date(2026, 11, 6, 12).toISOString() }],
      now,
    );
    expect(days[6].users).toBe(2);
    expect(days[1].properties).toBe(1);
    expect(days.reduce((n, d) => n + d.users, 0)).toBe(2);
  });
});
