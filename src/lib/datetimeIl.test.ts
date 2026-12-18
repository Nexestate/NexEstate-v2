import { describe, expect, it } from 'vitest';
import {
  addCalendarYearsYmd,
  businessTodayYmd,
  diffCalendarDays,
  formatBusinessDate,
} from './datetimeIl';

describe('datetimeIl', () => {
  it('uses Asia/Jerusalem calendar dates around UTC midnight', () => {
    // 22:30 UTC on 17 Dec is already 18 Dec in Jerusalem (winter UTC+2).
    expect(businessTodayYmd(new Date('2026-12-17T22:30:00Z'))).toBe('2026-12-18');
  });

  it('handles leap-year 29 Feb when adding a year', () => {
    expect(addCalendarYearsYmd('2024-02-29', 1)).toBe('2025-02-28');
    expect(addCalendarYearsYmd('2024-02-29', 4)).toBe('2028-02-29');
  });

  it('counts calendar days without timezone drift', () => {
    expect(diffCalendarDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(formatBusinessDate('2026-03-01')).toBe('01.03.2026');
  });
});
