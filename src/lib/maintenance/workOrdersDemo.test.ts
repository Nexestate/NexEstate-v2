import { describe, expect, it } from 'vitest';
import { workOrdersForProperty } from './workOrdersDemo';

describe('workOrdersDemo', () => {
  it('filters by property id', () => {
    expect(workOrdersForProperty('prop-3')).toHaveLength(3);
    expect(workOrdersForProperty('missing')).toHaveLength(0);
  });
});