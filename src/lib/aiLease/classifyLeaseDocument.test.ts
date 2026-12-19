import { describe, expect, it } from 'vitest';
import { classifyLeaseDocumentText } from './classifyLeaseDocument';

describe('classifyLeaseDocumentText', () => {
  it('classifies extension and price annexes before a generic lease', () => {
    expect(classifyLeaseDocumentText('נספח הארכה לחוזה שכירות')).toBe('extension_addendum');
    expect(classifyLeaseDocumentText('נספח שינוי דמי שכירות')).toBe('price_addendum');
    expect(classifyLeaseDocumentText('הסכם שכירות למשרד')).toBe('new_lease');
  });
});
