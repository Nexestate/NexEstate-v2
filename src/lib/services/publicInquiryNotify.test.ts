import { describe, expect, it } from 'vitest';

/** Mirrors Edge/SQL delivery statuses accepted for admin retry UI. */
const RETRYABLE = new Set([
  'failed',
  'skipped_no_provider',
  'skipped_no_recipient',
  undefined,
  null,
  '',
]);

function shouldShowRetry(
  visitor: string | null | undefined,
  admin: string | null | undefined,
): boolean {
  return (
    RETRYABLE.has(visitor as string | null | undefined) ||
    RETRYABLE.has(admin as string | null | undefined) ||
    !visitor ||
    !admin
  );
}

describe('public inquiry notify retry UI gate', () => {
  it('hides retry when both channels already accepted by provider', () => {
    expect(shouldShowRetry('sent_to_provider', 'sent_to_provider')).toBe(false);
  });

  it('shows retry when either channel failed or never attempted', () => {
    expect(shouldShowRetry('failed', 'sent_to_provider')).toBe(true);
    expect(shouldShowRetry('sent_to_provider', 'skipped_no_recipient')).toBe(true);
    expect(shouldShowRetry(null, null)).toBe(true);
  });
});
