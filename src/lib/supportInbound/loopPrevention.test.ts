import { describe, expect, it } from 'vitest';
import { evaluateInboundLoopRisk, isLikelyAutoresponse } from './loopPrevention';

describe('loopPrevention', () => {
  it('blocks auto-submitted vacation replies', () => {
    expect(isLikelyAutoresponse({ 'auto-submitted': 'auto-replied' })).toBe(true);
    const gate = evaluateInboundLoopRisk({
      headers: { 'auto-submitted': 'auto-generated' },
      from: 'user@example.com',
    });
    expect(gate.allow).toBe(false);
    if (!gate.allow) expect(gate.reason).toBe('autoresponse_header');
  });

  it('blocks mailer-daemon loops', () => {
    const gate = evaluateInboundLoopRisk({ from: 'Mailer-Daemon@nexestate.co' });
    expect(gate.allow).toBe(false);
    if (!gate.allow) expect(gate.reason).toBe('mailer_daemon_from');
  });

  it('blocks precedence bulk/junk autoresponses', () => {
    expect(isLikelyAutoresponse({ precedence: 'bulk' })).toBe(true);
    const gate = evaluateInboundLoopRisk({ headers: { precedence: 'junk' }, from: 'user@example.com' });
    expect(gate.allow).toBe(false);
    if (!gate.allow) expect(gate.reason).toBe('autoresponse_header');
  });

  it('blocks excessive References depth', () => {
    const refs = Array.from({ length: 60 }, (_, i) => `<m${i}@example.com>`).join(' ');
    const gate = evaluateInboundLoopRisk({ from: 'user@example.com', references: refs });
    expect(gate.allow).toBe(false);
    if (!gate.allow) expect(gate.reason).toBe('references_depth');
  });

  it('blocks echo from owned support domain', () => {
    const gate = evaluateInboundLoopRisk({
      from: 'support@nexestate.co',
      ownedFromDomains: ['nexestate.co'],
    });
    expect(gate.allow).toBe(false);
    if (!gate.allow) expect(gate.reason).toBe('owned_domain_echo');
  });

  it('allows normal user replies', () => {
    const gate = evaluateInboundLoopRisk({
      from: 'customer@example.com',
      headers: {},
      references: '<a@b> <c@d>',
    });
    expect(gate).toEqual({ allow: true });
  });
});