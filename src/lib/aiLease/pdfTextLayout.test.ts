import { describe, expect, it } from 'vitest';
import { layoutPdfPageText, looksLikeFloorPlanPage } from './pdfTextLayout';

describe('pdfTextLayout', () => {
  it('orders Hebrew items right-to-left on the same line', () => {
    const text = layoutPdfPageText([
      { str: 'כהן', transform: [1, 0, 0, 1, 40, 700] },
      { str: 'דני', transform: [1, 0, 0, 1, 90, 700] },
      { str: 'השוכר:', transform: [1, 0, 0, 1, 160, 700] },
    ]);
    expect(text).toBe('השוכר: דני כהן');
  });

  it('flags sparse drawing pages as floor plans', () => {
    expect(looksLikeFloorPlanPage('תשריט נכס', 4)).toBe(true);
    expect(looksLikeFloorPlanPage('חוזה שכירות בין הצדדים לתקופה של שנה עם דמי שכירות מפורטים בהמשך המסמך', 40)).toBe(
      false,
    );
  });
});
