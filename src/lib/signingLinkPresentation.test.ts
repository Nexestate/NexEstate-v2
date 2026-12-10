import { describe, expect, it } from 'vitest';
import { presentSigningLink } from './signingLinkPresentation';
import type { SigningLink } from '../types/domain';

const base: SigningLink = {
  id: '1',
  token: 'abc',
  client_name: 'Test',
  agreement_type: 'exclusive',
  status: 'pending',
};

describe('presentSigningLink', () => {
  it('marks brokerage draft', () => {
    const p = presentSigningLink({
      ...base,
      hidden_details: JSON.stringify({ isBrokerageDraft: true, v: 1 }),
    });
    expect(p.isDraft).toBe(true);
    expect(p.lifecycleLabel).toBe('טיוטה');
  });

  it('shows signed lifecycle', () => {
    const p = presentSigningLink({ ...base, status: 'signed', signed_at: new Date().toISOString(), pdf_url: 'x' });
    expect(p.isSigned).toBe(true);
    expect(p.pdfLabel).toContain('מוכן');
  });
});