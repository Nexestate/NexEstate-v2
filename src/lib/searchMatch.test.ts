import { describe, expect, it } from 'vitest';
import { searchRecords } from './searchMatch';

const records = [
  { id: '1', title: 'אמרטק', subtitle: 'ח.פ. 514987654', keywords: ['0501112233', 'office@example.com'] },
  { id: '2', title: 'דני כהן', subtitle: 'שוכר', keywords: ['0520000000'] },
  { id: '3', title: 'North Star Ltd', subtitle: 'vendor', keywords: ['515000111'] },
];

describe('searchRecords', () => {
  it('finds a partial Hebrew company name', () => {
    expect(searchRecords(records, 'אמרטק').map((row) => row.id)).toEqual(['1']);
  });

  it('matches identifiers, phone and email', () => {
    expect(searchRecords(records, '514987654')[0]?.id).toBe('1');
    expect(searchRecords(records, '0501112233')[0]?.id).toBe('1');
    expect(searchRecords(records, 'office@example.com')[0]?.id).toBe('1');
  });

  it('supports multi-word and English queries', () => {
    expect(searchRecords(records, 'north star')[0]?.id).toBe('3');
    expect(searchRecords(records, 'דני').map((row) => row.id)).toContain('2');
  });

  it('tolerates a small spelling error', () => {
    expect(searchRecords(records, 'אמרתק')[0]?.id).toBe('1');
  });
});
