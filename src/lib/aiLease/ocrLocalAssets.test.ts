import { describe, expect, it } from 'vitest';
import { assertSameOriginAssetUrl, localTesseractWorkerOptions, OCR_LANG_PATH } from './ocrLocalAssets';

describe('ocrLocalAssets', () => {
  it('keeps language files on the same origin', () => {
    expect(OCR_LANG_PATH.startsWith('/')).toBe(true);
    expect(localTesseractWorkerOptions().langPath).toBe('/tessdata');
    expect(localTesseractWorkerOptions().workerPath).toBe('/tesseract/worker.min.js');
    expect(() => assertSameOriginAssetUrl('https://cdn.jsdelivr.net/npm/tesseract.js', 'https://nexestate.co')).toThrow();
    expect(() => assertSameOriginAssetUrl('/tessdata/heb.traineddata.gz', 'https://nexestate.co')).not.toThrow();
  });
});
