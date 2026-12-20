import { describe, expect, it } from 'vitest';
import { companyIdReviewHint, isValidIsraeliCompanyId } from './israeliCompanyId';

describe('israeliCompanyId', () => {
  it('validates known good company numbers', () => {
    expect(isValidIsraeliCompanyId('516136066')).toBe(true);
  });

  it('flags common OCR typo', () => {
    expect(isValidIsraeliCompanyId('516130066')).toBe(false);
    expect(companyIdReviewHint('516130066')).toMatch(/ביקורת/);
  });
});