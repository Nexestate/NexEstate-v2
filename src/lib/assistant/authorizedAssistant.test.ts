import { describe, expect, it } from 'vitest';
import { answerAuthorizedQuestion } from './authorizedAssistant';

describe('authorizedAssistant', () => {
  const facts = {
    activeLeases: 29,
    overduePayments: 2,
    overdueAmount: 1500,
    openTasks: 4,
    expiringLeases: 3,
  };

  it('answers from authorized facts only', () => {
    expect(answerAuthorizedQuestion('כמה חוזים פעילים?', facts).answerHe).toContain('29');
    expect(answerAuthorizedQuestion('תשלומים באיחור', facts).usedFacts).toContain('overduePayments');
    expect(answerAuthorizedQuestion('איפה מייבאים חוזה?', facts).href).toBe('/broker/lease-import');
  });

  it('answers the current business date and time', () => {
    const answer = answerAuthorizedQuestion('מה התאריך והשעה עכשיו?', facts);
    expect(answer.answerHe).toContain('Asia/Jerusalem');
    expect(answer.usedFacts).toEqual([]);
  });
});
