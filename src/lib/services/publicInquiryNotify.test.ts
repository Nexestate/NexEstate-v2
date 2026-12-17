import { describe, expect, it } from 'vitest';
import { shouldShowEmailRetry } from '../publicInquiryLabels';

describe('public inquiry notify retry UI gate', () => {
  it('hides retry when both channels already accepted by provider', () => {
    expect(shouldShowEmailRetry('sent_to_provider', 'sent_to_provider')).toBe(false);
  });

  it('shows retry when either channel failed or never attempted', () => {
    expect(shouldShowEmailRetry('failed', 'sent_to_provider')).toBe(true);
    expect(shouldShowEmailRetry('sent_to_provider', 'skipped_no_recipient')).toBe(true);
    expect(shouldShowEmailRetry(null, null)).toBe(true);
  });
});
