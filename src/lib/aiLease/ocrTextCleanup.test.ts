import { describe, expect, it } from 'vitest';
import { cleanupOcrDisplayText, displayTextLooksGarbled } from './ocrTextCleanup';
import { formatIndexationValueHe, INDEXATION_NEEDS_REVIEW_HE } from './indexationPresentation';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('cleanupOcrDisplayText', () => {
  it('keeps spaces between ordinary Hebrew words', () => {
    expect(cleanupOcrDisplayText('הצמדה למדד המחירים לצרכן')).toBe('הצמדה למדד המחירים לצרכן');
  });

  it('rejoins letter-spaced OCR runs', () => {
    expect(cleanupOcrDisplayText('ה צ מ ד ה למדד')).toBe('הצמדה למדד');
  });
});

describe('displayTextLooksGarbled', () => {
  it('accepts readable clauses', () => {
    expect(displayTextLooksGarbled('דמי השכירות יהיו צמודים למדד המחירים לצרכן הידוע ב-1.7.2021')).toBe(false);
  });

  it('flags OCR noise', () => {
    expect(displayTextLooksGarbled('ןו| :1}) 8ח" ,,.~ שג] 1|ע ק4ל ]]')).toBe(true);
  });
});

describe('indexation detection', () => {
  it('does not invent CPI indexation from a word that merely contains מדד', () => {
    const ex = parseLeaseTextToExtraction({
      fileName: 'a.pdf',
      text: 'לפיכך הוסכם, הוצהר והותנה בין המדדים כדלקמן:\nדמי שכירות 5000 ש"ח',
      pageCount: 1,
    });
    expect(ex.fields.indexation?.value).toBeNull();
  });

  it('detects a real CPI clause', () => {
    const ex = parseLeaseTextToExtraction({
      fileName: 'a.pdf',
      text: 'דמי השכירות יהיו צמודים למדד המחירים לצרכן כל 12 חודשים',
      pageCount: 1,
    });
    expect((ex.fields.indexation?.value as { type?: string } | null)?.type).toBe('cpi');
  });
});

describe('formatIndexationValueHe with noisy notes', () => {
  it('shows a review prompt instead of OCR noise', () => {
    expect(formatIndexationValueHe({ type: 'cpi', notes: 'ןו| :1}) 8ח" ,,.~ שג] 1|ע ק4ל ]]' })).toBe(
      INDEXATION_NEEDS_REVIEW_HE,
    );
  });
});
