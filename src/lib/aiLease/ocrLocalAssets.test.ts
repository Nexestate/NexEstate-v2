import { describe, expect, it } from 'vitest';
import { assertSameOriginAssetUrl, localTesseractWorkerOptions, looksLikeGzip, OCR_LANG_PATH } from './ocrLocalAssets';

describe('ocrLocalAssets', () => {
  it('keeps language files on the same origin', () => {
    expect(OCR_LANG_PATH.startsWith('/')).toBe(true);
    expect(localTesseractWorkerOptions().langPath).toBe('/tessdata');
    expect(localTesseractWorkerOptions().workerPath).toBe('/tesseract/worker.min.js');
    expect(() => assertSameOriginAssetUrl('https://cdn.jsdelivr.net/npm/tesseract.js', 'https://nexestate.co')).toThrow();
    expect(() => assertSameOriginAssetUrl('/tessdata/heb.traineddata.gz', 'https://nexestate.co')).not.toThrow();
  });

  it('detects gzip magic so unpacked language files fail closed', () => {
    expect(looksLikeGzip(new Uint8Array([0x1f, 0x8b, 0x08]).buffer)).toBe(true);
    expect(looksLikeGzip(new Uint8Array([0x54, 0x65, 0x73]).buffer)).toBe(false);
  });
});
