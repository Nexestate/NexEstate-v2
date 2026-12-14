import { describe, expect, it } from 'vitest';
import { computeYieldResults } from './calculatorYield';

describe('computeYieldResults', () => {
  it('computes gross and net with vacancy and acquisition costs', () => {
    const r = computeYieldResults({
      price: 2_000_000,
      rent: 8_000,
      expenses: 1_500,
      downPayment: 500_000,
      vacancyPct: 5,
      acquisitionCosts: 80_000,
    });
    expect(r.annualGrossRent).toBe(96_000);
    expect(r.effectiveRent).toBeCloseTo(7600, 5);
    expect(r.annualNet).toBeCloseTo((7600 - 1500) * 12, 5);
    expect(r.grossYield).toBeCloseTo(4.8, 2);
    expect(r.netYield).toBeCloseTo((r.annualNet / 2_000_000) * 100, 2);
    expect(r.cashOnCash).toBeCloseTo((r.annualNet / 580_000) * 100, 2);
  });

  it('matches documented synthetic example (2M, 8k rent, 5% vacancy)', () => {
    const r = computeYieldResults({
      price: 2_000_000,
      rent: 8_000,
      expenses: 1_500,
      downPayment: 500_000,
      vacancyPct: 5,
      acquisitionCosts: 80_000,
    });
    const annualNet = (8000 * 0.95 - 1500) * 12;
    expect(r.annualGrossRent).toBe(96_000);
    expect(r.annualNet).toBe(annualNet);
    expect(r.grossYield).toBeCloseTo(4.8, 4);
    expect(r.netYield).toBeCloseTo((annualNet / 2_000_000) * 100, 4);
  });

  it('clamps vacancy above 100% to 100%', () => {
    const r = computeYieldResults({
      price: 1_000_000,
      rent: 10_000,
      expenses: 0,
      downPayment: 0,
      vacancyPct: 150,
      acquisitionCosts: 0,
    });
    expect(r.effectiveRent).toBe(0);
    expect(r.annualNet).toBe(0);
  });

  it('returns zeros when price is zero', () => {
    const r = computeYieldResults({
      price: 0,
      rent: 5_000,
      expenses: 0,
      downPayment: 0,
      vacancyPct: 0,
      acquisitionCosts: 0,
    });
    expect(r.grossYield).toBe(0);
    expect(r.netYield).toBe(0);
  });
});