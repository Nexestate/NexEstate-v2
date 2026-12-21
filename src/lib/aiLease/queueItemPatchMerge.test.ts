import { describe, expect, it } from 'vitest';

/** Mirrors useAiLeaseImportQueue synchronous merge behaviour. */
function mergePatches(
  rows: Array<{ id: string; a?: number; b?: number }>,
  id: string,
  patch: { a?: number; b?: number },
) {
  const prev = rows;
  const row = prev.find((r) => r.id === id);
  if (!row) return prev;
  const merged = { ...row, ...patch };
  return prev.map((r) => (r.id === id ? merged : r));
}

describe('queue patch merge', () => {
  it('applies two sequential patches without dropping the first', () => {
    type Row = { id: string; a?: number; b?: number };
    let ref: Row[] = [{ id: '1', a: 1 }];
    ref = mergePatches(ref, '1', { a: 2 });
    ref = mergePatches(ref, '1', { b: 3 });
    expect(ref[0]).toEqual({ id: '1', a: 2, b: 3 });
  });
});