import { describe, expect, it } from 'vitest';
import {
  parsePropertyLocationFromText,
  repairOcrBusinessMarkers,
  resolveTenantDisplayName,
  stripCompanyNumberFromName,
} from './entityNormalize';

describe('entityNormalize', () => {
  it('repairs p.m. OCR as company id marker', () => {
    const out = repairOcrBusinessMarkers('השוכר p.m. 516136066');
    expect(out).toContain('ח.פ.');
  });

  it('strips company number from display name', () => {
    const { name, companyNumber } = stripCompanyNumberFromName('אמרטק בע"מ ח.פ. 516136066');
    expect(companyNumber).toBe('516136066');
    expect(name).not.toContain('516136066');
  });

  it('parses street number and city from Hebrew OCR', () => {
    const loc = parsePropertyLocationFromText('ברחוב המתכת 34 בכרמיאל, בקומה 2. היחידה');
    expect(loc.formattedAddress).toContain('המתכת 34');
    expect(loc.city).toBe('כרמיאל');
    expect(loc.floor).toBe(2);
  });

  it('parses address without explicit רחוב prefix', () => {
    const loc = parsePropertyLocationFromText('המתכת 34 בכרמיאל, בקומה 2. היחוע');
    expect(loc.formattedAddress).toContain('המתכת 34');
    expect(loc.city).toBe('כרמיאל');
  });

  it('prefers company over signatory personal name', () => {
    const r = resolveTenantDisplayName({
      blockName: 'ד.ט. אמרטק אלקטרוניקה בע"מ ח.פ. 516136066',
      regexName: 'דוד טייטלמך',
      signatoryName: 'דוד טייטלמך',
    });
    expect(r.display_name).toContain('אמרטק');
    expect(r.display_name).not.toBe('דוד טייטלמך');
  });
});