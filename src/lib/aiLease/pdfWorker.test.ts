import { describe, expect, it } from 'vitest';
import { resolvePdfWorkerSrc } from './pdfWorker';

describe('resolvePdfWorkerSrc', () => {
  it('accepts a same-origin worker URL string', () => {
    expect(resolvePdfWorkerSrc('/assets/pdf.worker.min.mjs')).toBe('/assets/pdf.worker.min.mjs');
  });

  it('rejects a missing worker URL instead of hanging', () => {
    expect(() => resolvePdfWorkerSrc('')).toThrow(/PDF/);
  });
});
