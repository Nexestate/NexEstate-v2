import { describe, expect, it } from 'vitest';
import { answerAuthorizedQuestion } from './authorizedAssistant';

describe('authorizedAssistant', () => {
  const facts = {
    activeLeases: 29,
    overduePayments: 2,
    overdueAmount: 1500,
    openTasks: 4,
    expiringLeases: 3,
    vacantUnits: 2,
    unitsBecomingVacant: 1,
    expectedContractIncome6m: 120000,
    depositsRecorded: 4,
    openMaintenance: 3,
    rentChangePercent: 8.5,
    rentChangePairs: 2,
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

  it('answers operational questions without inventing guarantee expiry', () => {
    expect(answerAuthorizedQuestion('מהן ההכנסות הצפויות?', facts).answerHe).toContain('120,000');
    expect(answerAuthorizedQuestion('אילו ערבויות דורשות חידוש?', facts).answerHe).toContain('אין במערכת מועד פקיעת ערבות');
    expect(answerAuthorizedQuestion('אילו יחידות צפויות להתפנות?', facts).usedFacts).toContain('unitsBecomingVacant');
    expect(answerAuthorizedQuestion('אילו משימות תחזוקה פתוחות?', facts).answerHe).toContain('3');
    expect(
      answerAuthorizedQuestion('בכמה השתנו דמי השכירות?', { ...facts, rentChangePercent: null, rentChangePairs: 0 })
        .answerHe,
    ).toContain('לא מומצא');
  });
});
