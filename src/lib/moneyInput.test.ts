import { describe, expect, it } from 'vitest';
import {
  applyMoneyFieldChange,
  caretIndexForDigitCount,
  formatMoneyDisplay,
  moneyRawToNumber,
  sanitizeMoneyRaw,
} from './moneyInput';

describe('moneyInput', () => {
  it('formats thousands while typing', () => {
    expect(formatMoneyDisplay('2500000', 0)).toBe('2,500,000');
    expect(formatMoneyDisplay('1000', 0)).toBe('1,000');
  });

  it('supports two decimals', () => {
    expect(formatMoneyDisplay('5416.2', 2)).toBe('5,416.20');
    expect(sanitizeMoneyRaw('5,416.20', 2)).toBe('5416.20');
  });

  it('parses to number for API', () => {
    expect(moneyRawToNumber('2,500,000')).toBe(2500000);
    expect(moneyRawToNumber('')).toBeNull();
  });

  it('applyMoneyFieldChange formats full amount', () => {
    const r = applyMoneyFieldChange('2500000', 7, 0);
    expect(r.raw).toBe('2500000');
    expect(r.display).toBe('2,500,000');
  });

  it('caretIndexForDigitCount follows digit positions', () => {
    expect(caretIndexForDigitCount('2,500,000', 2)).toBe(3);
    expect(caretIndexForDigitCount('2,500,000', 4)).toBe(5);
  });

  it('applyMoneyFieldChange handles paste-scale values', () => {
    const r = applyMoneyFieldChange('2,500,000.50', 14, 2);
    expect(r.raw).toBe('2500000.50');
    expect(r.display).toBe('2,500,000.50');
  });

  it('empty sanitize stays empty not zero', () => {
    expect(sanitizeMoneyRaw('', 0)).toBe('');
    expect(formatMoneyDisplay('', 0)).toBe('');
  });
});