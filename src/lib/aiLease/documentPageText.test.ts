import { describe, expect, it } from 'vitest';
import { replaceDocumentPage, splitDocumentPages } from './documentPageText';

const doc = '--- עמוד 1 ---\nאחד\n\n--- עמוד 2 ---\nשתיים ישן\n\n--- עמוד 3 ---\nשלוש';

describe('replaceDocumentPage', () => {
  it('replaces only the requested page', () => {
    const next = replaceDocumentPage(doc, 2, '--- עמוד 2 ---\nשתיים חדש');
    const pages = splitDocumentPages(next);
    expect(pages.get(1)).toBe('--- עמוד 1 ---\nאחד');
    expect(pages.get(2)).toBe('--- עמוד 2 ---\nשתיים חדש');
    expect(pages.get(3)).toBe('--- עמוד 3 ---\nשלוש');
  });

  it('inserts a missing page in order', () => {
    const next = replaceDocumentPage('--- עמוד 1 ---\nא\n\n--- עמוד 3 ---\nג', 2, 'ב');
    expect([...splitDocumentPages(next).keys()]).toEqual([1, 2, 3]);
  });
});
