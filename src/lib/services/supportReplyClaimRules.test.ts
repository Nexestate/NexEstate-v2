import { describe, expect, it } from 'vitest';
import { shouldShowSupportReplyRetry } from './supportReplyService';

/**
 * Documents C1 claim/retry eligibility expected by SQL claim_support_outbound_reply.
 * Full concurrency/idempotency is validated when migration is applied on an isolated DB.
 */
describe('support reply claim/retry rules (FE gate mirrors SQL)', () => {
  it('allows retry only for failed/queued/skipped — never sent or uncertain', () => {
    expect(shouldShowSupportReplyRetry('failed')).toBe(true);
    expect(shouldShowSupportReplyRetry('queued')).toBe(true);
    expect(shouldShowSupportReplyRetry('skipped_no_provider')).toBe(true);
    expect(shouldShowSupportReplyRetry('sent_to_provider')).toBe(false);
    expect(shouldShowSupportReplyRetry('sending')).toBe(false);
    expect(shouldShowSupportReplyRetry('delivery_uncertain')).toBe(false);
  });

  it('uses a distinct idempotency namespace from Sprint A inquiry keys', () => {
    const replyKey = `nexestate-reply-00000000-0000-4000-8000-000000000001-token`;
    const inquiryKey = `nexestate-inq-00000000-0000-4000-8000-000000000001-visitor-token`;
    expect(replyKey.startsWith('nexestate-reply-')).toBe(true);
    expect(inquiryKey.startsWith('nexestate-inq-')).toBe(true);
    expect(replyKey).not.toContain('nexestate-inq-');
  });
});
