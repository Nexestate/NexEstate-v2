import { describe, expect, it } from 'vitest';
import { buildBrokerageHiddenDetailsForCreate } from './brokerageAgreementDraftService';
import { brokerageExtraDefaults } from '../../components/property/BrokerageAgreementSteps';

describe('buildBrokerageHiddenDetailsForCreate', () => {
  it('includes agreement_clauses and wizard_version 3 for direct create', () => {
    const raw = buildBrokerageHiddenDetailsForCreate({
      ...brokerageExtraDefaults,
      agreement_clauses: 'סעיף בדיקה',
    });
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect(parsed.wizard_version).toBe(3);
    expect(parsed.agreement_clauses).toBe('סעיף בדיקה');
    expect(parsed.vat_mode).toBeDefined();
  });
});