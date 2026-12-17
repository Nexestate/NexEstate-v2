import { describe, expect, it } from 'vitest';
import {
  emailStatusLabel,
  inquiryTypeLabel,
  retryOutcomeMessage,
  shouldShowEmailRetry,
} from './publicInquiryLabels';

describe('publicInquiryLabels', () => {
  it('maps delivery statuses to human Hebrew labels', () => {
    expect(emailStatusLabel(null)).toBe('טרם נשלח');
    expect(emailStatusLabel('sending')).toBe('שולח...');
    expect(emailStatusLabel('sent_to_provider')).toBe('הועבר לשליחה');
    expect(emailStatusLabel('failed')).toBe('השליחה נכשלה');
    expect(emailStatusLabel('skipped_no_recipient')).toContain('דולג');
  });

  it('maps inquiry types', () => {
    expect(inquiryTypeLabel('general')).toBe('פנייה כללית');
  });

  it('gates retry visibility', () => {
    expect(shouldShowEmailRetry('sent_to_provider', 'sent_to_provider')).toBe(false);
    expect(shouldShowEmailRetry(null, null)).toBe(true);
    expect(shouldShowEmailRetry('failed', 'sent_to_provider')).toBe(true);
  });

  it('builds retry outcome messages without false success wording for no-ops', () => {
    expect(retryOutcomeMessage('no_eligible_channels').text).toContain('לא נדרשת');
    expect(retryOutcomeMessage('both_channels_sent').tone).toBe('success');
    expect(retryOutcomeMessage('all_failed').tone).toBe('error');
    expect(retryOutcomeMessage('partial_sent').tone).toBe('warning');
    expect(retryOutcomeMessage('delivery_uncertain').text).toContain('לא ניתן לאמת');
    expect(retryOutcomeMessage('delivery_uncertain').tone).toBe('warning');
  });
});
