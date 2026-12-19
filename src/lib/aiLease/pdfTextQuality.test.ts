import { describe, expect, it } from 'vitest';
import { documentTextLooksWeak, pageTextLooksWeak } from './pdfTextQuality';

describe('pdfTextQuality', () => {
  it('treats a short or garbled page as weak so OCR still runs', () => {
    expect(pageTextLooksWeak('--- עמוד 1 ---\n@@ ##')).toBe(true);
    expect(pageTextLooksWeak('lorem ipsum 12345 '.repeat(8))).toBe(true);
  });

  it('accepts a readable Hebrew lease page', () => {
    const text =
      '--- עמוד 1 ---\nהסכם שכירות בין המשכיר לבין השוכר דמי שכירות חודשיים כתובת הנכס תקופת השכירות';
    expect(pageTextLooksWeak(text)).toBe(false);
    expect(documentTextLooksWeak([text])).toBe(false);
  });
});
