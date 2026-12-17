import { describe, expect, it } from 'vitest';
import {
  assertServiceRequestStatusTransition,
  canTransitionServiceRequestStatus,
} from './workOrderStatusTransitions';

describe('workOrderStatusTransitions', () => {
  it('allows open → scheduled and blocks open → done', () => {
    expect(canTransitionServiceRequestStatus('open', 'scheduled')).toBe(true);
    expect(canTransitionServiceRequestStatus('open', 'done')).toBe(false);
    expect(canTransitionServiceRequestStatus('open', 'cancelled')).toBe(true);
  });

  it('treats done and cancelled as terminal', () => {
    expect(canTransitionServiceRequestStatus('done', 'open')).toBe(false);
    expect(canTransitionServiceRequestStatus('cancelled', 'scheduled')).toBe(false);
  });

  it('assertServiceRequestStatusTransition throws on illegal move', () => {
    expect(() => assertServiceRequestStatusTransition('open', 'done')).toThrow(/לא חוקי/);
    expect(() => assertServiceRequestStatusTransition('scheduled', 'done')).not.toThrow();
  });
});