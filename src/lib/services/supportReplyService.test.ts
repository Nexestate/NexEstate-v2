import { describe, expect, it } from 'vitest';
import {
  applyReplyTemplate,
  shouldShowSupportReplyRetry,
  supportReplyDeliveryLabel,
  supportReplyOutcomeMessage,
  type SupportReplyTemplate,
} from './supportReplyService';

const tpl: SupportReplyTemplate = {
  id: '1',
  slug: 'general_ack',
  locale: 'he',
  name: 'מענה',
  subject_template: 'תשובה — {{subject}}',
  body_template: 'שלום {{name}},\n\n{{body}}\n\n{{brand}}',
  is_active: true,
};

describe('supportReplyService helpers', () => {
  it('applies template placeholders without leaking raw tokens', () => {
    const out = applyReplyTemplate(tpl, { name: 'נועה', subject: 'שאלה', body: 'פרטים' });
    expect(out.subject).toBe('תשובה — שאלה');
    expect(out.body).toContain('נועה');
    expect(out.body).toContain('פרטים');
    expect(out.body).toContain('NexEstate');
    expect(out.body).not.toContain('{{');
  });

  it('labels delivery without claiming mailbox delivery', () => {
    expect(supportReplyDeliveryLabel('sent_to_provider')).toContain('הועבר לספק');
    expect(supportReplyDeliveryLabel('sent_to_provider')).not.toMatch(/נמסר ללקוח|delivered to recipient/i);
    expect(supportReplyDeliveryLabel('delivery_uncertain')).toContain('לא ניתן לאמת');
    expect(supportReplyDeliveryLabel('sending')).toBe('מתבצעת שליחה');
  });

  it('gates retry: failed yes, uncertain/sent no', () => {
    expect(shouldShowSupportReplyRetry('failed')).toBe(true);
    expect(shouldShowSupportReplyRetry('queued')).toBe(true);
    expect(shouldShowSupportReplyRetry('sent_to_provider')).toBe(false);
    expect(shouldShowSupportReplyRetry('delivery_uncertain', true)).toBe(false);
    expect(shouldShowSupportReplyRetry('sending')).toBe(false);
  });

  it('maps outcomes to human flashes', () => {
    expect(supportReplyOutcomeMessage('sent_to_provider').tone).toBe('success');
    expect(supportReplyOutcomeMessage('delivery_uncertain').tone).toBe('warning');
    expect(supportReplyOutcomeMessage('all_failed').tone).toBe('error');
    expect(supportReplyOutcomeMessage('already_complete').tone).toBe('info');
  });
});
