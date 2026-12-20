import { describe, expect, it } from 'vitest';
import { formatIndexationValueHe } from './indexationPresentation';

describe('formatIndexationValueHe', () => {
  it('formats CPI indexation without JSON', () => {
    const line = formatIndexationValueHe({
      type: 'cpi',
      frequency_months: 12,
      notes: 'מדד בסיס ידוע',
    });
    expect(line).toContain('מדד המחירים');
    expect(line).toContain('12');
    expect(line).not.toContain('frequency_months');
  });
});